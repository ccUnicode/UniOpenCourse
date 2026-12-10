import 'multer';
import { Test, TestingModule } from '@nestjs/testing';
import { MaterialsService } from './materials.service';
import { PrismaService } from '../prisma.service';
import { StorageCleanupService } from '../storage/storage-cleanup.service';
import { StorageService } from '../storage/storage.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma';
import * as fs from 'fs';
import { Readable } from 'stream';

jest.mock('fs', () => ({
  ...jest.requireActual<typeof fs>('fs'),
  existsSync: jest.fn(),
  createReadStream: jest.fn(),
  promises: {
    unlink: jest.fn(),
  },
}));

describe('MaterialsService', () => {
  let service: MaterialsService;

  const mockPrismaService = {
    $transaction: jest.fn(),
    material: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const mockCleanup = {
    discardUpload: jest.fn(),
    enqueue: jest.fn(),
    processPending: jest.fn(),
  };

  const mockStorageService = {
    uploadFile: jest.fn(),
    deleteFile: jest.fn(),
    getFileStream: jest.fn(),
  };

  beforeEach(async () => {
    mockPrismaService.$transaction.mockImplementation(
      (run: (tx: typeof mockPrismaService) => unknown) => run(mockPrismaService),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MaterialsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: StorageCleanupService,
          useValue: mockCleanup,
        },
        {
          provide: StorageService,
          useValue: mockStorageService,
        },
      ],
    }).compile();

    service = module.get<MaterialsService>(MaterialsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createFile', () => {
    it('should upload to Cloudflare R2 and save the resulting URL', async () => {
      const dto = { class_id: 1, filename: 'documento.pdf' };
      const mockFile = {
        originalname: 'documento.pdf',
        buffer: Buffer.from('dummy-data'),
      } as Express.Multer.File;

      const r2Url = 'https://pub-abc.r2.dev/materials/materials-123.pdf';
      mockStorageService.uploadFile.mockResolvedValue({
        url: r2Url,
        key: 'materials/materials-123.pdf',
      });

      const expectedResult = {
        material_id: 1,
        class_id: dto.class_id,
        material_type: 'file',
        filename: dto.filename,
        file_path: r2Url,
      };

      mockPrismaService.material.create.mockResolvedValue(expectedResult);

      const result = await service.createFile(dto, mockFile);

      expect(mockStorageService.uploadFile).toHaveBeenCalledWith(mockFile, 'materials');
      expect(result).toEqual(expectedResult);
      expect(mockPrismaService.material.create).toHaveBeenCalledWith({
        data: {
          class_id: dto.class_id,
          material_type: 'file',
          filename: dto.filename,
          file_path: r2Url,
        },
      });
    });

    it('should throw BadRequestException if file is undefined', async () => {
      const dto = { class_id: 1, filename: 'documento.pdf' };
      await expect(service.createFile(dto, undefined)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
    });

    it('should delete uploaded R2 file if DB creation fails', async () => {
      const dto = { class_id: 1, filename: 'documento.pdf' };
      const mockFile = {
        originalname: 'documento.pdf',
        buffer: Buffer.from('dummy-data'),
      } as Express.Multer.File;

      const r2Url = 'https://pub-abc.r2.dev/materials/materials-123.pdf';
      mockStorageService.uploadFile.mockResolvedValue({
        url: r2Url,
        key: 'materials/materials-123.pdf',
      });

      mockPrismaService.material.create.mockRejectedValue(
        new Error('DB connection failed'),
      );

      await expect(service.createFile(dto, mockFile)).rejects.toThrow(
        'DB connection failed',
      );
      expect(mockCleanup.discardUpload).toHaveBeenCalledWith(r2Url);
    });
  });

  describe('createLink', () => {
    it('should create a material of type "link"', async () => {
      const dto = {
        class_id: 1,
        filename: 'Video de YouTube',
        url_link: 'https://youtube.com',
      };
      const expectedResult = { material_id: 2, ...dto, material_type: 'link' };

      mockPrismaService.material.create.mockResolvedValue(expectedResult);

      const result = await service.createLink(dto);

      expect(result).toEqual(expectedResult);
      expect(mockPrismaService.material.create).toHaveBeenCalledWith({
        data: {
          ...dto,
          material_type: 'link',
        },
      });
    });
  });

  describe('createReference', () => {
    it('should create a material of type "reference"', async () => {
      const dto = {
        class_id: 1,
        filename: 'Mi Libro',
        written_reference: 'Capítulo 4, página 20',
      };
      const expectedResult = { material_id: 3, ...dto, material_type: 'reference' };

      mockPrismaService.material.create.mockResolvedValue(expectedResult);

      const result = await service.createReference(dto);

      expect(result).toEqual(expectedResult);
      expect(mockPrismaService.material.create).toHaveBeenCalledWith({
        data: {
          ...dto,
          material_type: 'reference',
        },
      });
    });
  });

  describe('update', () => {
    it('should update filename and url_link for a "link" material without touching storage', async () => {
      const existing = {
        material_id: 2,
        class_id: 1,
        material_type: 'link',
        filename: 'Enlace antiguo',
        url_link: 'https://old.example.com',
        written_reference: null,
        file_path: null,
      };
      const dto = {
        filename: 'Enlace actualizado',
        url_link: 'https://new.example.com',
      };
      const expected = { ...existing, ...dto };

      mockPrismaService.material.findUnique.mockResolvedValue(existing);
      mockPrismaService.material.update.mockResolvedValue(expected);

      const result = await service.update(2, dto);

      expect(result).toEqual(expected);
      expect(mockPrismaService.material.update).toHaveBeenCalledWith({
        where: { material_id: 2 },
        data: {
          filename: 'Enlace actualizado',
          url_link: 'https://new.example.com',
        },
      });
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
      expect(mockCleanup.enqueue).not.toHaveBeenCalled();
    });

    it('should update filename and written_reference for a "reference" material', async () => {
      const existing = {
        material_id: 3,
        class_id: 1,
        material_type: 'reference',
        filename: 'Libro antiguo',
        url_link: null,
        written_reference: 'Cap. 1',
        file_path: null,
      };
      const dto = {
        filename: 'Libro actualizado',
        written_reference: 'Cap. 2, pp. 15-30',
      };
      const expected = { ...existing, ...dto };

      mockPrismaService.material.findUnique.mockResolvedValue(existing);
      mockPrismaService.material.update.mockResolvedValue(expected);

      const result = await service.update(3, dto);

      expect(result).toEqual(expected);
      expect(mockPrismaService.material.update).toHaveBeenCalledWith({
        where: { material_id: 3 },
        data: {
          filename: 'Libro actualizado',
          written_reference: 'Cap. 2, pp. 15-30',
        },
      });
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
    });

    it('should update only filename on a "file" material when no replacement file is provided', async () => {
      const existing = {
        material_id: 4,
        class_id: 1,
        material_type: 'file',
        filename: 'guia-vieja.pdf',
        url_link: null,
        written_reference: null,
        file_path: 'https://pub-abc.r2.dev/materials/old.pdf',
      };
      const dto = { filename: 'Guía Laboratorio 1' };
      const expected = { ...existing, filename: dto.filename };

      mockPrismaService.material.findUnique.mockResolvedValue(existing);
      mockPrismaService.material.update.mockResolvedValue(expected);

      const result = await service.update(4, dto);

      expect(result).toEqual(expected);
      expect(mockPrismaService.material.update).toHaveBeenCalledWith({
        where: { material_id: 4 },
        data: { filename: 'Guía Laboratorio 1' },
      });
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
      expect(mockCleanup.enqueue).not.toHaveBeenCalled();
      expect(mockCleanup.processPending).not.toHaveBeenCalled();
    });

    it('should upload new file, update DB with optimistic lock, enqueue old file, and process pending cleanups', async () => {
      const oldUrl = 'https://pub-abc.r2.dev/materials/old-111.pdf';
      const newUrl = 'https://pub-abc.r2.dev/materials/new-222.pdf';
      const existing = {
        material_id: 5,
        class_id: 1,
        material_type: 'file',
        filename: 'Separata 1',
        url_link: null,
        written_reference: null,
        file_path: oldUrl,
      };
      const mockFile = {
        originalname: 'separata-corregida.pdf',
        buffer: Buffer.from('new-pdf-bytes'),
      } as Express.Multer.File;
      const dto = { filename: 'Separata 1 (Corregida)' };
      const updatedRecord = {
        ...existing,
        filename: dto.filename,
        file_path: newUrl,
      };

      mockPrismaService.material.findUnique.mockResolvedValue(existing);
      mockStorageService.uploadFile.mockResolvedValue({
        url: newUrl,
        key: 'materials/new-222.pdf',
      });
      mockPrismaService.material.update.mockResolvedValue(updatedRecord);
      mockCleanup.enqueue.mockResolvedValue(undefined);
      mockCleanup.processPending.mockResolvedValue(undefined);

      const result = await service.update(5, dto, mockFile);

      expect(result).toEqual(updatedRecord);
      expect(mockStorageService.uploadFile).toHaveBeenCalledWith(mockFile, 'materials');
      expect(mockPrismaService.material.update).toHaveBeenCalledWith({
        where: {
          material_id: 5,
          file_path: oldUrl,
        },
        data: {
          filename: 'Separata 1 (Corregida)',
          file_path: newUrl,
        },
      });
      expect(mockCleanup.enqueue).toHaveBeenCalledWith(oldUrl, mockPrismaService);
      expect(mockCleanup.processPending).toHaveBeenCalledTimes(1);
      expect(mockCleanup.discardUpload).not.toHaveBeenCalled();
    });

    it('should discard newly uploaded file and rethrow when DB transaction fails', async () => {
      const oldUrl = 'https://pub-abc.r2.dev/materials/old-111.pdf';
      const newUrl = 'https://pub-abc.r2.dev/materials/new-222.pdf';
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_id: 5,
        class_id: 1,
        material_type: 'file',
        filename: 'Separata 1',
        file_path: oldUrl,
      });
      mockStorageService.uploadFile.mockResolvedValue({
        url: newUrl,
        key: 'materials/new-222.pdf',
      });
      mockPrismaService.material.update.mockRejectedValue(
        new Error('Database write failed'),
      );

      const mockFile = {
        originalname: 'nuevo.pdf',
        buffer: Buffer.from('pdf'),
      } as Express.Multer.File;

      await expect(service.update(5, {}, mockFile)).rejects.toThrow(
        'Database write failed',
      );
      expect(mockCleanup.discardUpload).toHaveBeenCalledWith(newUrl);
      expect(mockCleanup.processPending).not.toHaveBeenCalled();
    });

    it('should discard newly uploaded file and throw ConflictException on concurrent P2025 race', async () => {
      const oldUrl = 'https://pub-abc.r2.dev/materials/old-111.pdf';
      const newUrl = 'https://pub-abc.r2.dev/materials/new-222.pdf';
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_id: 5,
        class_id: 1,
        material_type: 'file',
        filename: 'Separata 1',
        file_path: oldUrl,
      });
      mockStorageService.uploadFile.mockResolvedValue({
        url: newUrl,
        key: 'materials/new-222.pdf',
      });
      mockPrismaService.material.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '7.0.0',
        }),
      );

      const mockFile = {
        originalname: 'nuevo.pdf',
        buffer: Buffer.from('pdf'),
      } as Express.Multer.File;

      await expect(service.update(5, {}, mockFile)).rejects.toThrow(ConflictException);
      expect(mockCleanup.discardUpload).toHaveBeenCalledWith(newUrl);
    });

    it('should throw NotFoundException on metadata update when P2025 occurs concurrently', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_id: 2,
        class_id: 1,
        material_type: 'link',
        filename: 'Link',
        url_link: 'https://example.com',
      });
      mockPrismaService.material.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '7.0.0',
        }),
      );

      await expect(service.update(2, { filename: 'Nuevo nombre' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when neither fields nor file are provided', async () => {
      await expect(service.update(1, {})).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.material.findUnique).not.toHaveBeenCalled();
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException before uploading when material does not exist', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue(null);
      const mockFile = {
        originalname: 'nuevo.pdf',
        buffer: Buffer.from('pdf'),
      } as Express.Multer.File;

      await expect(service.update(999, {}, mockFile)).rejects.toThrow(NotFoundException);
      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
    });

    it('should reject incompatible fields or files based on material_type before uploading', async () => {
      const mockFile = {
        originalname: 'nuevo.pdf',
        buffer: Buffer.from('pdf'),
      } as Express.Multer.File;

      mockPrismaService.material.findUnique.mockResolvedValueOnce({
        material_id: 1,
        material_type: 'file',
        file_path: 'old.pdf',
      });
      await expect(
        service.update(1, { url_link: 'https://example.com' }),
      ).rejects.toThrow(BadRequestException);

      mockPrismaService.material.findUnique.mockResolvedValueOnce({
        material_id: 2,
        material_type: 'link',
        url_link: 'https://example.com',
      });
      await expect(service.update(2, {}, mockFile)).rejects.toThrow(BadRequestException);

      mockPrismaService.material.findUnique.mockResolvedValueOnce({
        material_id: 3,
        material_type: 'reference',
        written_reference: 'Texto',
      });
      await expect(service.update(3, {}, mockFile)).rejects.toThrow(BadRequestException);

      expect(mockStorageService.uploadFile).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should delete a material by its ID and clean up R2 file if URL', async () => {
      const materialId = 10;
      const r2Url = 'https://pub-abc.r2.dev/materials/materials-123.pdf';
      const expectedResult = {
        material_id: materialId,
        filename: 'test.pdf',
        material_type: 'file',
        file_path: r2Url,
      };

      mockPrismaService.material.findUnique.mockResolvedValue(expectedResult);
      mockPrismaService.material.delete.mockResolvedValue(expectedResult);
      mockStorageService.deleteFile.mockResolvedValue(true);

      const result = await service.remove(materialId);

      expect(result).toEqual(expectedResult);
      expect(mockPrismaService.material.delete).toHaveBeenCalledWith({
        where: { material_id: materialId },
      });
      expect(mockStorageService.deleteFile).toHaveBeenCalledWith(r2Url);
    });

    it('should delete a material by its ID and unlink local file via storageService', async () => {
      const materialId = 10;
      const expectedResult = {
        material_id: materialId,
        filename: 'test.pdf',
        material_type: 'file',
        file_path: 'local-test.pdf',
      };

      mockPrismaService.material.findUnique.mockResolvedValue(expectedResult);
      mockPrismaService.material.delete.mockResolvedValue(expectedResult);
      mockStorageService.deleteFile.mockResolvedValue(true);
      mockStorageService.deleteFile.mockResolvedValue(true);

      const result = await service.remove(materialId);

      expect(result).toEqual(expectedResult);
      expect(mockStorageService.deleteFile).toHaveBeenCalledWith('local-test.pdf');
      expect(mockPrismaService.material.delete).toHaveBeenCalledWith({
        where: { material_id: materialId },
      });
    });

    it('should throw InternalServerErrorException and preserve DB record if storage cleanup throws', async () => {
      const materialId = 10;
      const materialRecord = {
        material_id: materialId,
        filename: 'test.pdf',
        material_type: 'file',
        file_path: 'https://pub-abc.r2.dev/materials/test.pdf',
      };

      mockPrismaService.material.findUnique.mockResolvedValue(materialRecord);
      mockStorageService.deleteFile.mockRejectedValue(new Error('S3 connection timeout'));

      await expect(service.remove(materialId)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(mockPrismaService.material.delete).not.toHaveBeenCalled();
    });

    it('should throw InternalServerErrorException and preserve DB record if storage cleanup returns false', async () => {
      const materialId = 10;
      const materialRecord = {
        material_id: materialId,
        filename: 'test.pdf',
        material_type: 'file',
        file_path: 'https://pub-abc.r2.dev/materials/test.pdf',
      };

      mockPrismaService.material.findUnique.mockResolvedValue(materialRecord);
      mockStorageService.deleteFile.mockResolvedValue(false);

      await expect(service.remove(materialId)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(mockPrismaService.material.delete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if material does not exist', async () => {
      const materialId = 999;
      mockPrismaService.material.findUnique.mockResolvedValue(null);

      await expect(service.remove(materialId)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.material.findUnique).toHaveBeenCalledWith({
        where: { material_id: materialId },
      });
    });
  });

  describe('getDownloadableFile', () => {
    it('should throw NotFoundException if material does not exist', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue(null);
      await expect(service.getDownloadableFile(999)).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if material is not a file', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'link',
        file_path: 'test.pdf',
      });
      await expect(service.getDownloadableFile(1)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if material file_path is empty', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'file',
        file_path: null,
      });
      await expect(service.getDownloadableFile(1)).rejects.toThrow(BadRequestException);
    });

    it('should return stream and filename when file is stored in Cloudflare R2', async () => {
      const r2Url = 'https://pub-abc.r2.dev/materials/materials-123.pdf';
      const mockStream = { pipe: jest.fn() } as unknown as Readable;
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'file',
        file_path: r2Url,
        filename: 'documento',
      });
      mockStorageService.getFileStream.mockResolvedValue(mockStream);

      const result = await service.getDownloadableFile(1);

      expect(mockStorageService.getFileStream).toHaveBeenCalledWith(r2Url);
      expect(result).toEqual({
        stream: mockStream,
        filename: 'documento.pdf',
      });
    });

    it('should throw NotFoundException if physical file stream is null', async () => {
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'file',
        file_path: 'test.pdf',
      });
      mockStorageService.getFileStream.mockResolvedValue(null);

      await expect(service.getDownloadableFile(1)).rejects.toThrow(NotFoundException);
    });

    it('should return a read stream and filename if local file exists', async () => {
      const mockStream = { pipe: jest.fn() } as unknown as Readable;
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'file',
        file_path: 'test.pdf',
        filename: 'original.pdf',
      });
      mockStorageService.getFileStream.mockResolvedValue(mockStream);

      const result = await service.getDownloadableFile(1);

      expect(mockStorageService.getFileStream).toHaveBeenCalledWith('test.pdf');
      expect(result).toEqual({
        stream: mockStream,
        filename: 'original.pdf',
      });
    });

    it('should return a read stream and original filename when file is stored as local URL', async () => {
      const localUrl = 'http://localhost:3001/storage/materials/TAREA-3-12345.pdf';
      const mockStream = { pipe: jest.fn() } as unknown as Readable;
      mockPrismaService.material.findUnique.mockResolvedValue({
        material_type: 'file',
        file_path: localUrl,
        filename: 'TAREA 3',
      });
      mockStorageService.getFileStream.mockResolvedValue(mockStream);

      const result = await service.getDownloadableFile(1);

      expect(mockStorageService.getFileStream).toHaveBeenCalledWith(localUrl);
      expect(result).toEqual({
        stream: mockStream,
        filename: 'TAREA 3.pdf',
      });
    });
  });
});
