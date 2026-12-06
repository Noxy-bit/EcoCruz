import { Module } from "@nestjs/common";

import { UserService } from "../user.service";
import { UserInvitationRepository } from "./user-invitation.repository";
import { UserInvitationService } from "./user-invitation.service";

@Module({
    imports:[UserService],
    providers:[UserInvitationRepository, UserInvitationService],
    exports:[UserInvitationService]

})
export class UserInvitationModule {}