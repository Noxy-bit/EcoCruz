import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { EcoCruzModule, IncidentStatus, UserRole } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { ReportsCompatController } from '../compat/reports-compat.controller';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

describe('Incident access', () => {
  const supervisor: AuthUserContext = {
    userId: 'supervisor', organizationId: 'org-1', role: UserRole.hse_supervisor,
    institutionProfile: 'BOMBEROS', email: 'fire@example.test', isDemo: false,
  };
  const incident = {
    id: 'incident-1', organizationId: 'org-1', assignedToId: 'operator-1',
    module: EcoCruzModule.eco_incendios, status: IncidentStatus.detected,
    detectedAt: new Date(),
    reporterId: 'citizen-1', reportedByLabel: 'reporter@example.test', closureNotes: 'Private',
    reporter: { email: 'reporter@example.test', fullName: 'Private Reporter' },
    assignedTo: { email: 'assignee@example.test', fullName: 'Private Assignee' },
    aiAnalyses: [],
  };

  function createHarness() {
    const prisma = {
      organization: { findFirst: jest.fn().mockResolvedValue(null) },
      incident: {
        findUnique: jest.fn().mockResolvedValue(incident),
        findMany: jest.fn().mockResolvedValue([incident]),
        update: jest.fn().mockResolvedValue(incident),
      },
      user: { findUnique: jest.fn() },
    };
    const service = new IncidentsService(prisma as any, {} as any);
    return {
      prisma,
      native: new IncidentsController(service, {} as any),
      compat: new ReportsCompatController(prisma as any, {} as any, service, {} as any),
    };
  }

  it('rejects cross-organization updates through both controllers', async () => {
    const { native, compat, prisma } = createHarness();
    const actor = { ...supervisor, organizationId: 'org-2' };
    await expect(native.updateStatus(incident.id, { status: IncidentStatus.in_progress }, actor))
      .rejects.toThrow(ForbiddenException);
    await expect(compat.updateStatus('incendio', incident.id, { status: 'IN_PROGRESS' }, actor))
      .rejects.toThrow(ForbiddenException);
    expect(prisma.incident.update).not.toHaveBeenCalled();
  });

  it('rejects cross-module edits and disallows a wrong section alias', async () => {
    const { native, compat, prisma } = createHarness();
    const water = { ...supervisor, institutionProfile: 'SAGUAPAC' };
    await expect(native.updateStatus(incident.id, { status: IncidentStatus.in_progress }, water))
      .rejects.toThrow(ForbiddenException);
    await expect(compat.updateStatus('desague', incident.id, { status: 'IN_PROGRESS' }, water))
      .rejects.toThrow(ForbiddenException);
    await expect(compat.updateStatus('desague', incident.id, { status: 'IN_PROGRESS' }, supervisor))
      .rejects.toThrow(NotFoundException);
    expect(prisma.incident.update).not.toHaveBeenCalled();
  });

  it('rejects operators outside the incident organization or module and prevents self-assignment', async () => {
    const { native, prisma } = createHarness();
    const assignment = { status: IncidentStatus.assigned, assignedToId: 'operator-2' };
    const operator = { role: UserRole.operator, isActive: true };
    prisma.user.findUnique.mockResolvedValueOnce({ ...operator, organizationId: 'org-2' });
    prisma.user.findUnique.mockResolvedValueOnce({
      ...operator, organizationId: 'org-1', institutionProfile: 'SAGUAPAC',
    });
    await expect(native.updateStatus(incident.id, assignment, supervisor)).rejects.toThrow(ForbiddenException);
    await expect(native.updateStatus(incident.id, assignment, supervisor)).rejects.toThrow(ForbiddenException);
    await expect(native.updateStatus(incident.id, assignment, {
      ...supervisor, role: UserRole.operator, userId: 'operator-1',
    })).rejects.toThrow(ForbiddenException);
    expect(prisma.incident.update).not.toHaveBeenCalled();
  });

  it('allows updating an assigned incident from the same organization and module', async () => {
    const { native, prisma } = createHarness();
    await native.updateStatus(incident.id, { status: IncidentStatus.in_progress }, {
      ...supervisor, role: UserRole.operator, userId: 'operator-1',
    });
    expect(prisma.incident.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: IncidentStatus.in_progress }),
    }));
  });

  it('retains the verified closure time on reassignment of a closed incident', async () => {
    const { native, prisma } = createHarness();
    prisma.incident.findUnique.mockResolvedValueOnce({
      ...incident, status: IncidentStatus.verified_closed, verifiedClosedAt: new Date('2026-01-01'),
    });
    prisma.user.findUnique.mockResolvedValue({ organizationId: incident.organizationId, role: UserRole.operator, isActive: true });
    await native.updateStatus(incident.id, {
      status: IncidentStatus.verified_closed, assignedToId: 'replacement-operator',
    }, supervisor);
    expect(prisma.incident.update.mock.calls[0][0].data).not.toHaveProperty('verifiedClosedAt');
  });

  it.each([null, 'another-operator'])('omits status controls when the managed incident is assigned to %s', async (assignedToId) => {
    const { native, compat, prisma } = createHarness();
    const operator = { ...supervisor, role: UserRole.operator, userId: 'operator-1' };
    const assignment = { ...incident, assignedToId };
    prisma.incident.findUnique.mockResolvedValueOnce(assignment);
    prisma.incident.findMany.mockResolvedValueOnce([assignment, { ...incident, id: 'own-incident' }]);
    await expect(native.updateStatus(incident.id, { status: IncidentStatus.in_progress }, operator))
      .rejects.toThrow(ForbiddenException);
    const rows = await compat.listManaged('incendio', operator);
    expect(rows).toEqual([expect.objectContaining({ canUpdateStatus: false }), expect.objectContaining({ canUpdateStatus: true })]);
    expect(rows[1]).not.toHaveProperty('assignedToId');
  });

  it('does not serialize reporter or assignee identity and private notes in public results', async () => {
    const { native, compat } = createHarness();
    const results = [
      ...(await native.list({})),
      await native.findOne(incident.id),
      ...(await compat.list('incendio')),
      ...(await compat.map()),
    ];
    for (const item of results) {
      for (const field of ['reporterId', 'reportedByLabel', 'reportedBy', 'reporter', 'assignedToId', 'assignedTo', 'closureNotes']) {
        expect(item).not.toHaveProperty(field);
      }
    }
  });
});
