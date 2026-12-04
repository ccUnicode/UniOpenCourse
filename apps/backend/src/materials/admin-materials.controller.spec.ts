import 'multer';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AdminMaterialsController } from './admin-materials.controller';
import { MaterialsService } from './materials.service';
import { UpdateMaterialDto } from './dto/update-material.dto';

describe('AdminMaterialsController', () => {
  let controller: AdminMaterialsController;

  // Mock service
  const mockMaterialsService = {
    createFile: jest.fn(),
    createLink: jest.fn(),
    createReference: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminMaterialsController],
      providers: [
        {
          provide: MaterialsService,
          useValue: mockMaterialsService,
        },
      ],
    }).compile();

    controller = module.get<AdminMaterialsController>(AdminMaterialsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require ADMIN role', () => {
    const roles = Reflect.getMetadata('roles', AdminMaterialsController) as string[];
    expect(roles).toContain('ADMIN');
  });

  describe('createFile', () => {
    it('should call service.createFile', async () => {
      const dto = { class_id: 1, filename: 'test.pdf' };

      const mockFile = {
        originalname: 'test.pdf',
        filename: 'test-123.pdf',
      } as Express.Multer.File;

      const expectedResult = { material_id: 1, ...dto, material_type: 'file' };
      mockMaterialsService.createFile.mockResolvedValue(expectedResult);

      const result = await controller.createFile(dto, mockFile);

      expect(result).toEqual(expectedResult);
      expect(mockMaterialsService.createFile).toHaveBeenCalledWith(dto, mockFile);
    });
  });

  describe('update', () => {
    it('should delegate JSON metadata updates to service.update without file', async () => {
      const dto: UpdateMaterialDto = {
        filename: 'Nuevo nombre',
        url_link: 'https://uniopencourse.ccunicode.org/recurso',
      };
      const expectedResult = {
        material_id: 7,
        material_type: 'link',
        ...dto,
      };
      mockMaterialsService.update.mockResolvedValue(expectedResult);

      const result = await controller.update(7, dto, undefined);

      expect(result).toEqual(expectedResult);
      expect(mockMaterialsService.update).toHaveBeenCalledWith(7, dto, undefined);
    });

    it('should delegate multipart file replacement to service.update with uploaded file', async () => {
      const dto: UpdateMaterialDto = { filename: 'Guía actualizada' };
      const mockFile = {
        originalname: 'guia-v2.pdf',
        mimetype: 'application/pdf',
      } as Express.Multer.File;
      const expectedResult = {
        material_id: 8,
        material_type: 'file',
        filename: 'Guía actualizada',
        file_path: 'https://pub-abc.r2.dev/materials/guia-v2.pdf',
      };
      mockMaterialsService.update.mockResolvedValue(expectedResult);

      const result = await controller.update(8, dto, mockFile);

      expect(result).toEqual(expectedResult);
      expect(mockMaterialsService.update).toHaveBeenCalledWith(8, dto, mockFile);
    });

    it('should validate and trim UpdateMaterialDto fields through ValidationPipe', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      });

      const transformed = (await pipe.transform(
        {
          filename: '  Separata 2  ',
          url_link: '  https://example.org/recurso  ',
        },
        { type: 'body', metatype: UpdateMaterialDto },
      )) as UpdateMaterialDto;

      expect(transformed.filename).toBe('Separata 2');
      expect(transformed.url_link).toBe('https://example.org/recurso');
      expect(transformed.written_reference).toBeUndefined();

      await expect(
        pipe.transform(
          { filename: '   ' },
          { type: 'body', metatype: UpdateMaterialDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform({ filename: null }, { type: 'body', metatype: UpdateMaterialDto }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { url_link: 'http://insecure.example.org' },
          { type: 'body', metatype: UpdateMaterialDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform({ class_id: 2 }, { type: 'body', metatype: UpdateMaterialDto }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('should call service.remove with a number', async () => {
      const materialId = 1;
      const expectedResult = { material_id: 1, filename: 'test.pdf' };

      mockMaterialsService.remove.mockResolvedValue(expectedResult);

      const result = await controller.remove(materialId);

      expect(result).toEqual(expectedResult);
      expect(mockMaterialsService.remove).toHaveBeenCalledWith(1);
    });
  });
});
