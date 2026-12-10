'use client';

import React, { useState } from 'react';
import { X, FolderPlus, Loader2 } from 'lucide-react';
import { createCategory } from '@/services/categories.service';

const CATEGORY_LIMITS = {
  name: 100,
  description: 500,
};

interface CreateCategoryModalProps {
  setIsCreateModalOpen: (open: boolean) => void;
  loadCategories: () => void;
}

export default function CreateCategoryModal({
  setIsCreateModalOpen,
  loadCategories,
}: CreateCategoryModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    const trimmedName = formData.name.trim();
    const trimmedDescription = formData.description.trim();

    if (!trimmedName) {
      errors.name = 'El nombre de la categoría es obligatorio.';
    } else if (trimmedName.length > CATEGORY_LIMITS.name) {
      errors.name = `El nombre no puede exceder los ${CATEGORY_LIMITS.name} caracteres.`;
    }

    if (!trimmedDescription) {
      errors.description = 'La descripción es obligatoria.';
    } else if (trimmedDescription.length > CATEGORY_LIMITS.description) {
      errors.description = `La descripción no puede exceder los ${CATEGORY_LIMITS.description} caracteres.`;
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await createCategory({
        name: trimmedName,
        description: trimmedDescription,
      });
      setIsCreateModalOpen(false);
      loadCategories();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error al crear la categoría';
      setFormErrors({ general: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4">
      <div className="relative w-full max-w-lg rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl text-left">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-[#2B332F] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#123D30] text-[#13A47D]">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Nueva Categoría</h2>
              <p className="text-xs text-white/50">
                Registra una categoría para clasificar cursos.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsCreateModalOpen(false)}
            className="rounded-lg p-1.5 text-white/40 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error General */}
        {formErrors.general && (
          <div className="mt-4 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-sm text-red-400">
            {formErrors.general}
          </div>
        )}

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-white/70 mb-1.5">
              Nombre de la categoría *
            </label>
            <input
              type="text"
              value={formData.name}
              maxLength={CATEGORY_LIMITS.name}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, name: e.target.value }));
                if (formErrors.name) {
                  setFormErrors((prev) => {
                    const next = { ...prev };
                    delete next.name;
                    return next;
                  });
                }
              }}
              placeholder="Ej. Inteligencia Artificial, Matemáticas..."
              className="w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors"
            />
            <div className="flex justify-between items-center mt-1 text-xs">
              {formErrors.name ? (
                <span className="text-red-400">{formErrors.name}</span>
              ) : (
                <span className="text-transparent">.</span>
              )}
              <span className="text-white/30">
                {formData.name.length}/{CATEGORY_LIMITS.name}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-white/70 mb-1.5">
              Descripción *
            </label>
            <textarea
              rows={4}
              value={formData.description}
              maxLength={CATEGORY_LIMITS.description}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, description: e.target.value }));
                if (formErrors.description) {
                  setFormErrors((prev) => {
                    const next = { ...prev };
                    delete next.description;
                    return next;
                  });
                }
              }}
              placeholder="Describe el ámbito temático de esta categoría..."
              className="w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors resize-none"
            />
            <div className="flex justify-between items-center mt-1 text-xs">
              {formErrors.description ? (
                <span className="text-red-400">{formErrors.description}</span>
              ) : (
                <span className="text-transparent">.</span>
              )}
              <span className="text-white/30">
                {formData.description.length}/{CATEGORY_LIMITS.description}
              </span>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="pt-3 border-t border-[#2B332F] flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setIsCreateModalOpen(false)}
              className="rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Guardando...
                </>
              ) : (
                'Crear categoría'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
