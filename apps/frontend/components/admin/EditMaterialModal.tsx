'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  Link as LinkIcon,
  Upload,
  X,
} from 'lucide-react';
import { updateMaterial } from '@/services/materials.service';
import {
  MATERIAL_LIMITS,
  isAllowedMaterialFile,
  isHttpsUrl,
  mapMaterialFieldErrors,
} from '@/lib/api-errors';
import { getMaterialDownloadUrl, getStoredFileLabel } from '@/utils/material-format';
import type { AdminMaterial, MaterialType } from '@/interfaces/admin.interface';

export interface EditableMaterial {
  id: number;
  name: string;
  type: MaterialType;
  url?: string;
  reference?: string;
  filePath?: string;
}

interface EditMaterialModalProps {
  material: EditableMaterial | null;
  onClose: () => void;
  onSaved: (updated: AdminMaterial) => void;
}

type EditableFieldKey = 'name' | 'url' | 'reference' | 'file';

const TYPE_META: Record<MaterialType, { label: string; Icon: React.ElementType }> = {
  file: { label: 'Archivo PDF/Imagen', Icon: FileText },
  link: { label: 'Enlace externo', Icon: LinkIcon },
  reference: { label: 'Referencia escrita', Icon: BookOpen },
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Modal for editing an existing material's display name and type-specific content
 * (HTTPS link, written reference, or replacement file) via PATCH /admin/materials/:id.
 */
export function EditMaterialModal({
  material,
  onClose,
  onSaved,
}: EditMaterialModalProps) {
  if (!material) return null;

  return (
    <EditMaterialModalContent
      key={material.id}
      material={material}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function EditMaterialModalContent({
  material,
  onClose,
  onSaved,
}: {
  material: EditableMaterial;
  onClose: () => void;
  onSaved: (updated: AdminMaterial) => void;
}) {
  const [name, setName] = useState(material.name);
  const [url, setUrl] = useState(material.url ?? '');
  const [reference, setReference] = useState(material.reference ?? '');
  const [file, setFile] = useState<File | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Clears a single field validation error without disturbing unrelated field errors. */
  const clearFieldError = (field: EditableFieldKey) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const initialTarget = nameInputRef.current ?? dialogRef.current;
    initialTarget?.focus();

    return () => {
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key !== 'Tab') return;

      const container = dialogRef.current;
      if (!container) return;

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusable.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const isInside = active ? container.contains(active) : false;

      if (e.shiftKey) {
        if (!isInside || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!isInside || active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const { label: typeLabel, Icon: TypeIcon } = TYPE_META[material.type];
  const currentFileLabel = getStoredFileLabel(material.filePath, material.name);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();

    if (!trimmedName) {
      nextErrors.name = 'El nombre del material es obligatorio';
    }

    if (material.type === 'link') {
      const trimmedUrl = url.trim();
      if (!trimmedUrl) {
        nextErrors.url = 'El enlace del material es obligatorio';
      } else if (!isHttpsUrl(trimmedUrl)) {
        nextErrors.url = 'El enlace debe ser una URL HTTPS válida';
      }
    } else if (material.type === 'reference') {
      if (!reference.trim()) {
        nextErrors.reference = 'La referencia es obligatoria';
      }
    } else if (material.type === 'file' && file) {
      if (!isAllowedMaterialFile(file)) {
        nextErrors.file =
          'Tipo de archivo no permitido. Solo se aceptan PDFs, PNGs y JPEGs.';
      } else if (file.size > MATERIAL_LIMITS.fileSizeBytes) {
        nextErrors.file = `El archivo no puede superar ${MATERIAL_LIMITS.maxFileSizeLabel}.`;
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const updated = await updateMaterial(material.id, {
        filename: trimmedName,
        ...(material.type === 'link' && { url_link: url.trim() }),
        ...(material.type === 'reference' && {
          written_reference: reference.trim(),
        }),
        ...(material.type === 'file' && file && { file }),
      });

      onSaved(updated);
      onClose();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error al actualizar el material';
      setErrors(mapMaterialFieldErrors(message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-material-title"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-xl max-h-[90vh] overflow-x-hidden overflow-y-auto rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="edit-material-title" className="text-xl font-bold text-white">
              Editar material
            </h2>
            <p className="mt-1 text-sm text-white/50">
              Modifica el nombre o el contenido actual del recurso.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/40 hover:bg-white/5 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errors.general && (
          <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
            {errors.general}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-normal text-white/85">
              Tipo de material
            </span>
            <div className="flex items-center justify-between rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 py-2.5">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[#45D483]">
                <TypeIcon className="w-4 h-4" />
                {typeLabel}
              </span>
              <span className="text-xs text-white/40">No modificable</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-material-name"
              className="mb-1.5 block text-sm font-normal text-white/85"
            >
              Nombre del material
            </label>
            <input
              ref={nameInputRef}
              type="text"
              id="edit-material-name"
              maxLength={MATERIAL_LIMITS.filename}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
              }}
              className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
            />
            <p className="mt-1 text-right text-xs text-white/40">
              {name.length}/{MATERIAL_LIMITS.filename}
            </p>
            {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name}</p>}
          </div>

          {material.type === 'link' && (
            <div>
              <label
                htmlFor="edit-material-url"
                className="mb-1.5 block text-sm font-normal text-white/85"
              >
                URL del enlace
              </label>
              <input
                type="url"
                id="edit-material-url"
                maxLength={MATERIAL_LIMITS.url_link}
                placeholder="https://ejemplo.com"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  clearFieldError('url');
                }}
                className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
              />
              {errors.url && <p className="mt-1 text-xs text-red-400">{errors.url}</p>}
            </div>
          )}

          {material.type === 'reference' && (
            <div>
              <label
                htmlFor="edit-material-reference"
                className="mb-1.5 block text-sm font-normal text-white/85"
              >
                Referencia escrita
              </label>
              <textarea
                id="edit-material-reference"
                maxLength={MATERIAL_LIMITS.written_reference}
                rows={4}
                value={reference}
                onChange={(e) => {
                  setReference(e.target.value);
                  clearFieldError('reference');
                }}
                className="w-full rounded-[10px] border border-[#2B332F] bg-[#131716] p-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 resize-none"
              />
              <p className="mt-1 text-right text-xs text-white/40">
                {reference.length}/{MATERIAL_LIMITS.written_reference}
              </p>
              {errors.reference && (
                <p className="mt-1 text-xs text-red-400">{errors.reference}</p>
              )}
            </div>
          )}

          {material.type === 'file' && (
            <div className="space-y-3">
              <div>
                <span className="mb-1.5 block text-sm font-normal text-white/85">
                  Archivo actual
                </span>
                <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 shrink-0 text-[#13A47D]" />
                    <span
                      className="truncate text-sm text-white/80"
                      title={currentFileLabel}
                    >
                      {currentFileLabel}
                    </span>
                  </div>
                  <a
                    href={getMaterialDownloadUrl(material.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#13A47D] hover:underline"
                  >
                    Ver actual
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-normal text-white/85">
                  Reemplazar archivo (opcional)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    id="edit-material-file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      clearFieldError('file');
                    }}
                    className="sr-only peer"
                  />
                  <label
                    htmlFor="edit-material-file"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-[#157347] hover:bg-white/5 peer-focus-visible:border-[#157347] peer-focus-visible:ring-2 peer-focus-visible:ring-[#157347]/30"
                  >
                    <Upload className="w-4 h-4 text-[#13A47D]" />
                    Seleccionar nuevo archivo
                  </label>
                  {file ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-xs text-[#45D483] max-w-[220px]">
                        Nuevo: {file.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFile(null);
                          clearFieldError('file');
                          if (fileInputRef.current) {
                            fileInputRef.current.value = '';
                          }
                        }}
                        className="text-xs text-white/45 hover:text-white underline cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-white/40">
                      PDF, PNG o JPEG (máx. {MATERIAL_LIMITS.maxFileSizeLabel}). Deja vacío
                      para conservar el actual.
                    </span>
                  )}
                </div>
                {errors.file && (
                  <p className="mt-1 text-xs text-red-400">{errors.file}</p>
                )}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-[#2B332F]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
