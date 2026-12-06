import { Body, Controller, Post, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUserContext, CurrentUser } from '../auth/auth.decorators';
import { AnalyzeVisionDto } from './vision.dto';
import { VisionService } from './vision.service';

@ApiTags('vision')
@ApiBearerAuth()
@Controller('api/vision')
export class VisionController {
  constructor(private readonly visionService: VisionService) {}

  @Post('analyze')
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Analyze webcam frame (base64) or uploaded image with AI Vision, match Bolivian regulations, trigger alerts & incentives',
  })
  @ApiBody({ type: AnalyzeVisionDto })
  analyze(
    @Body() dto: AnalyzeVisionDto,
    @UploadedFiles() files?: Express.Multer.File[],
    @CurrentUser() user?: AuthUserContext,
  ) {
    const primaryFile = files && files.length > 0 ? files[0] : undefined;
    return this.visionService.analyzeAndPersist(dto, primaryFile, user);
  }
}
