'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  Plus,
  Trash2,
  ExternalLink,
  Search,
  X,
  Loader2,
  Folder,
} from 'lucide-react';

import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { Category } from '@/interfaces/category.interface';
import {
  getAdminCategoryById,
  updateCategory,
} from '@/services/categories.service';
import { getAdminCoursesList } from '@/services/courses.service';

const CATEGORY_LIMITS = {
  name: 100,
  description: 500,
};

interface AssignedCourse {
  course_id: number;
  name: string;
  course_code: string;
  url_image?: string;
  description?: string;
}

export default function AdminCategoryDetailPage() {
  const params = useParams();
  const categoryId = parseInt(params.categoryId as string, 10);

  const [category, setCategory] = useState<Category | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [is404, setIs404] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  // Assigned courses state
  const [assignedCourses, setAssignedCourses] = useState<AssignedCourse[]>([]);
  const [courseFilterQuery, setCourseFilterQuery] = useState('');

  // Modal to associate new courses
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [availableCourses, setAvailableCourses] = useState<AssignedCourse[]>([]);
  const [isLoadingAvailable, setIsLoadingAvailable] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [actionInProgressId, setActionInProgressId] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!isNaN(categoryId)) {
      loadCategoryData();
    } else {
      setIs404(true);
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId]);

  const loadCategoryData = async () => {
    setIsLoading(true);
    setIs404(false);
    try {
      const data = await getAdminCategoryById(categoryId);
      if (!data) {
        setIs404(true);
      } else {
        setCategory(data);
        setFormData({
          name: data.name || '',
          description: data.description || '',
        });
        setAssignedCourses(data.courses || []);
      }
    } catch (error) {
      console.error('Error loading category:', error);
      setIs404(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    setSaveSuccess('');

    const trimmedName = formData.name.trim();
    const trimmedDesc = formData.description.trim();

    if (!trimmedName) {
      setSaveError('El nombre de la categoría es obligatorio.');
      return;
    }
    if (trimmedName.length > CATEGORY_LIMITS.name) {
      setSaveError(
        `El nombre no puede exceder ${CATEGORY_LIMITS.name} caracteres.`,
      );
      return;
    }
    if (!trimmedDesc) {
      setSaveError('La descripción de la categoría es obligatoria.');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateCategory(categoryId, {
        name: trimmedName,
        description: trimmedDesc,
      });
      setCategory(updated);
      setSaveSuccess('Categoría actualizada exitosamente.');
      setTimeout(() => setSaveSuccess(''), 4000);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error al actualizar categoría';
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const openAssignModal = async () => {
    setIsAssignModalOpen(true);
    setIsLoadingAvailable(true);
    try {
      const courses = await getAdminCoursesList();
      setAvailableCourses(courses);
    } catch (error) {
      console.error('Error loading available courses:', error);
    } finally {
      setIsLoadingAvailable(false);
    }
  };

  const handleAssignCourse = async (courseToAssign: AssignedCourse) => {
    setActionInProgressId(courseToAssign.course_id);
    try {
      const currentIds = assignedCourses.map((c) => c.course_id);
      if (currentIds.includes(courseToAssign.course_id)) return;

      const newIds = [...currentIds, courseToAssign.course_id];
      const updated = await updateCategory(categoryId, {
        course_ids: newIds,
      });

      setCategory(updated);
      setAssignedCourses(updated.courses || []);
    } catch (error) {
      console.error('Error assigning course:', error);
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleRemoveCourse = async (courseIdToRemove: number) => {
    setActionInProgressId(courseIdToRemove);
    try {
      const currentIds = assignedCourses.map((c) => c.course_id);
      const newIds = currentIds.filter((id) => id !== courseIdToRemove);

      const updated = await updateCategory(categoryId, {
        course_ids: newIds,
      });

      setCategory(updated);
      setAssignedCourses(updated.courses || []);
    } catch (error) {
      console.error('Error removing course from category:', error);
    } finally {
      setActionInProgressId(null);
    }
  };

  const filteredAssignedCourses = assignedCourses.filter((course) => {
    const q = courseFilterQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      course.name.toLowerCase().includes(q) ||
      course.course_code.toLowerCase().includes(q)
    );
  });

  const assignedIds = new Set(assignedCourses.map((c) => c.course_id));
  const unassignedAvailableCourses = availableCourses.filter((c) => {
    if (assignedIds.has(c.course_id)) return false;
    const q = modalSearchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.course_code.toLowerCase().includes(q)
    );
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background-secondary text-white font-sans flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#157347] mx-auto"></div>
          <p className="mt-4 text-white/50">Cargando categoría...</p>
        </div>
      </div>
    );
  }

  if (is404 || !category) {
    return (
      <div className="min-h-screen bg-background-secondary text-white font-sans">
        <div className="flex min-h-[calc(100vh-70px)]">
          <AdminSidebar />
          <div className="flex-1 overflow-x-hidden px-4 py-8 lg:px-10 bg-background flex items-center justify-center">
            <div className="text-center max-w-md">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 mx-auto mb-4">
                <Folder className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-bold text-white">
                Categoría no encontrada
              </h1>
              <p className="mt-2 text-sm text-white/50">
                La categoría solicitada no existe o fue eliminada del sistema.
              </p>
              <Link
                href="/admin/categorias"
                className="mt-6 inline-flex items-center gap-2 rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Volver a Categorías
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background-secondary text-white font-sans">
      <div className="flex min-h-[calc(100vh-70px)]">
        <AdminSidebar />

        <div className="flex-1 overflow-x-hidden px-4 py-8 lg:px-10 bg-background">
          <div className="max-w-[1600px] mx-auto space-y-8">
            {/* Encabezado con breadcrumb y botón de retorno */}
            <div>
              <div className="text-sm text-white/50 mb-4 flex items-center gap-2">
                <Link
                  href="/admin/categorias"
                  className="hover:text-white transition-colors flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Categorías
                </Link>
                <span>/</span>
                <span className="text-white">{category.name}</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
                    {category.name}
                  </h1>
                  <p className="mt-1 text-sm text-white/50">
                    Edita la información de la categoría y gestiona los cursos
                    vinculados.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href="/admin/categorias"
                    className="rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white hover:bg-white/5 transition-colors text-center"
                  >
                    Volver a categorías
                  </Link>
                </div>
              </div>
            </div>

            {/* Sección 1: Ficha de información general */}
            <section className="rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6">
              <div className="flex items-center justify-between border-b border-[#2B332F] pb-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Ficha de la Categoría
                  </h2>
                  <p className="text-xs text-white/50 mt-0.5">
                    Actualiza el nombre o la descripción general.
                  </p>
                </div>
              </div>

              {saveError && (
                <div className="mb-5 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-sm text-red-400">
                  {saveError}
                </div>
              )}
              {saveSuccess && (
                <div className="mb-5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-sm text-emerald-400">
                  {saveSuccess}
                </div>
              )}

              <form onSubmit={handleSaveCategory} className="space-y-5">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/70">
                    Nombre de la categoría *
                  </label>
                  <input
                    type="text"
                    maxLength={CATEGORY_LIMITS.name}
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors"
                  />
                  <div className="flex justify-end mt-1 text-xs text-white/30">
                    {formData.name.length}/{CATEGORY_LIMITS.name}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/70">
                    Descripción *
                  </label>
                  <textarea
                    rows={3}
                    maxLength={CATEGORY_LIMITS.description}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    className="w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] px-4 py-3 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors resize-none"
                  />
                  <div className="flex justify-end mt-1 text-xs text-white/30">
                    {formData.description.length}/{CATEGORY_LIMITS.description}
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Guardando cambios...
                      </>
                    ) : (
                      'Guardar cambios'
                    )}
                  </button>
                </div>
              </form>
            </section>

            {/* Sección 2: Cursos asociados a esta categoría */}
            <section className="rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B332F] pb-4 mb-6">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-bold text-white">
                      Cursos Asignados
                    </h2>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#123D30] text-[#13A47D] border border-[#1A6B50]/40">
                      {assignedCourses.length}{' '}
                      {assignedCourses.length === 1 ? 'curso' : 'cursos'}
                    </span>
                  </div>
                  <p className="text-xs text-white/50 mt-1">
                    Cursos del catálogo que pertenecen a esta categoría temática.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openAssignModal}
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:outline-none focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Asociar cursos
                </button>
              </div>

              {/* Filtro de búsqueda en cursos asignados */}
              {assignedCourses.length > 0 && (
                <div className="mb-5 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                  <input
                    type="text"
                    value={courseFilterQuery}
                    onChange={(e) => setCourseFilterQuery(e.target.value)}
                    placeholder="Filtrar cursos asignados por nombre o código..."
                    className="h-10 w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors"
                  />
                </div>
              )}

              {/* Listado / Tabla de cursos asignados */}
              {assignedCourses.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[#2B332F] bg-[#151A17]">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-[#2B332F] bg-[#111514]">
                        <th className="px-5 py-3.5 text-xs font-medium uppercase tracking-wide text-white/45">
                          Curso y Código
                        </th>
                        <th className="px-5 py-3.5 text-xs font-medium uppercase tracking-wide text-white/45">
                          Descripción
                        </th>
                        <th className="px-5 py-3.5 text-xs font-medium uppercase tracking-wide text-white/45 text-right">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAssignedCourses.length > 0 ? (
                        filteredAssignedCourses.map((c) => (
                          <tr
                            key={c.course_id}
                            className="border-b border-[#2B332F] last:border-b-0 hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="px-5 py-4 min-w-[240px]">
                              <p className="text-sm font-semibold text-white">
                                {c.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#13A47D]">
                                {c.course_code}
                              </p>
                            </td>
                            <td className="px-5 py-4 max-w-[350px]">
                              <p className="text-xs text-white/60 line-clamp-2">
                                {c.description || 'Sin descripción'}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Link
                                  href={`/admin/cursos/${c.course_id}`}
                                  target="_blank"
                                  title="Ver curso en otra pestaña"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/35 hover:bg-white/5 hover:text-white transition-colors"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </Link>
                                <button
                                  type="button"
                                  disabled={actionInProgressId === c.course_id}
                                  onClick={() => handleRemoveCourse(c.course_id)}
                                  title="Quitar curso de esta categoría"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  {actionInProgressId === c.course_id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                  Desvincular
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-10 text-center text-sm text-white/40"
                          >
                            No se encontraron cursos que coincidan con la
                            búsqueda.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-xl border border-dashed border-[#2B332F] bg-[#151A17]">
                  <BookOpen className="w-10 h-10 text-white/10 mb-3" />
                  <p className="text-base font-medium text-white">
                    Sin cursos asociados
                  </p>
                  <p className="mt-1 text-xs text-white/50 max-w-sm">
                    Esta categoría no tiene cursos asignados aún. Asocia cursos
                    para que los estudiantes puedan filtrar por esta categoría.
                  </p>
                  <button
                    onClick={openAssignModal}
                    type="button"
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A8A56] transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Asociar cursos ahora
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Modal para asociar nuevos cursos */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4">
          <div className="relative w-full max-w-2xl rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl text-left max-h-[90vh] flex flex-col">
            {/* Encabezado del modal */}
            <div className="flex items-center justify-between border-b border-[#2B332F] pb-4">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Asociar Cursos a &quot;{category.name}&quot;
                </h3>
                <p className="text-xs text-white/50 mt-0.5">
                  Selecciona los cursos del catálogo que deseas incluir en esta
                  categoría.
                </p>
              </div>
              <button
                onClick={() => setIsAssignModalOpen(false)}
                className="rounded-lg p-1.5 text-white/40 hover:bg-white/5 hover:text-white transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Buscador dentro del modal */}
            <div className="py-4">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="text"
                  value={modalSearchQuery}
                  onChange={(e) => setModalSearchQuery(e.target.value)}
                  placeholder="Buscar curso disponible por nombre o código..."
                  className="h-10 w-full rounded-[10px] border border-[#2B332F] bg-[#151A17] pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors"
                />
              </div>
            </div>

            {/* Lista de cursos disponibles */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
              {isLoadingAvailable ? (
                <div className="py-12 text-center text-sm text-white/50">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#13A47D]" />
                  Cargando catálogo de cursos...
                </div>
              ) : unassignedAvailableCourses.length > 0 ? (
                unassignedAvailableCourses.map((c) => (
                  <div
                    key={c.course_id}
                    className="flex items-center justify-between p-3.5 rounded-xl border border-[#2B332F] bg-[#151A17] hover:border-[#1A6B50]/50 transition-colors"
                  >
                    <div className="min-w-0 pr-4">
                      <p className="text-sm font-semibold text-white truncate">
                        {c.name}
                      </p>
                      <p className="text-xs text-[#13A47D] mt-0.5">
                        {c.course_code}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={actionInProgressId === c.course_id}
                      onClick={() => handleAssignCourse(c)}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#157347] text-white text-xs font-semibold hover:bg-[#1A8A56] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {actionInProgressId === c.course_id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Asociando...
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Asociar
                        </>
                      )}
                    </button>
                  </div>
                ))
              ) : (
                <div className="py-12 text-center text-sm text-white/40">
                  {modalSearchQuery
                    ? 'No se encontraron cursos que coincidan con la búsqueda.'
                    : 'Todos los cursos del catálogo ya están asignados a esta categoría.'}
                </div>
              )}
            </div>

            {/* Pie del modal */}
            <div className="pt-4 border-t border-[#2B332F] flex justify-end">
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="rounded-[10px] bg-[#157347] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1A8A56] transition-colors cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
