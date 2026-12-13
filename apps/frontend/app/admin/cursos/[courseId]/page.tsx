'use client';

import { getAdminCourse as fetchCourse, updateCourse } from '@/services/courses.service';
import {
  getAdminClassesByCourse as fetchClasses,
  createClass,
  deleteClass,
} from '@/services/classes.service';
import { formatAdminDate } from '@/utils/admin-date';
import { getStorageImageUrl } from '@/utils/image-url';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { SquarePen, Trash2, Plus, BookOpen, ArrowLeft, ImageOff } from 'lucide-react';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import {
  CLASS_LIMITS,
  MATERIAL_LIMITS,
  isValidYoutubeWatchUrl,
  mapClassFieldErrors,
  sanitizeTrikawebUrl,
} from '@/lib/api-errors';

const COURSE_LIMITS = {
  name: 100,
  course_code: 10,
  description: 600,
  teacher: 50,
  url_trikaweb: 255,
};

import type {
  AdminClass as Class,
  AdminCourse as Course,
} from '@/interfaces/admin.interface';

// --- Main Page ---

export default function AdminCourseDetailPage() {
  const params = useParams();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const router = useRouter();
  const courseId = parseInt(params.courseId as string);

  const [courseInfo, setCourseInfo] = useState<Course | null>(null);
  const [classes, setClasses] = useState<Class[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  // Course form state (for inline editing)
  const [courseFormData, setCourseFormData] = useState({
    name: '',
    course_code: '',
    description: '',
    url_trikaweb: '',
    teacher_name: '',
    teacher_last_name: '',
    file: null as File | null,
  });
  const [selectedCoverPreview, setSelectedCoverPreview] = useState<string | null>(null);
  const [failedCoverSrc, setFailedCoverSrc] = useState<string | null>(null);
  const coverObjectUrlRef = useRef<string | null>(null);
  const selectedCoverFileRef = useRef<File | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const updateSelectedCover = (nextFile: File | null) => {
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = null;
    }
    const nextPreview = nextFile ? URL.createObjectURL(nextFile) : null;
    coverObjectUrlRef.current = nextPreview;
    selectedCoverFileRef.current = nextFile;
    setFailedCoverSrc(null);
    setSelectedCoverPreview(nextPreview);
    setCourseFormData((prev) => ({ ...prev, file: nextFile }));
  };

  useEffect(() => {
    return () => {
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
      }
    };
  }, []);

  // Delete modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [classToDelete, setClassToDelete] = useState<Class | null>(null);

  // Create modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newClass, setNewClass] = useState({
    title: '',
    description: '',
    url_youtube: '',
  });
  const [isCreating, setIsCreating] = useState(false);
  const [createClassErrors, setCreateClassErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (courseId) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const loadData = async (options: { preserveFormDraft?: boolean } = {}) => {
    const { preserveFormDraft = false } = options;
    if (!preserveFormDraft) {
      setIsLoading(true);
    }
    try {
      const [courseData, classesData] = await Promise.all([
        fetchCourse(courseId),
        fetchClasses(courseId),
      ]);
      setCourseInfo(courseData);
      if (!preserveFormDraft) {
        // teacher comes as { name, last_name } from the backend
        const teacherData = (
          courseData as unknown as { teacher?: { name: string; last_name: string } }
        ).teacher;
        updateSelectedCover(null);
        if (coverInputRef.current) {
          coverInputRef.current.value = '';
        }
        setCourseFormData({
          name: courseData.name,
          course_code: courseData.course_code,
          description: courseData.description || '',
          url_trikaweb: courseData.url_trikaweb || '',
          teacher_name: teacherData?.name || '',
          teacher_last_name: teacherData?.last_name || '',
          file: null,
        });
      }
      setClasses(classesData);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      if (!preserveFormDraft) {
        setIsLoading(false);
      }
    }
  };

  const handleSaveCourse = async () => {
    const submittedFile = courseFormData.file;
    if (submittedFile && submittedFile.size > MATERIAL_LIMITS.fileSizeBytes) {
      setSaveError(
        `La portada no puede superar ${MATERIAL_LIMITS.maxFileSizeLabel}.`,
      );
      setSaveSuccess('');
      return;
    }
    setIsSaving(true);
    setSaveError('');
    setSaveSuccess('');
    try {
      const sanitizedTrikaweb = sanitizeTrikawebUrl(courseFormData.url_trikaweb);
      if (sanitizedTrikaweb !== courseFormData.url_trikaweb) {
        setCourseFormData((prev) => ({ ...prev, url_trikaweb: sanitizedTrikaweb }));
      }
      const updated = await updateCourse(courseId, {
        name: courseFormData.name,
        course_code: courseFormData.course_code,
        description: courseFormData.description,
        url_trikaweb: sanitizedTrikaweb || undefined,
        teacher_name: courseFormData.teacher_name || undefined,
        teacher_last_name: courseFormData.teacher_last_name || undefined,
        file: submittedFile,
      } as Parameters<typeof updateCourse>[1]);
      setCourseInfo(updated);
      setFailedCoverSrc(null);
      if (selectedCoverFileRef.current === submittedFile) {
        updateSelectedCover(null);
        if (coverInputRef.current) {
          coverInputRef.current.value = '';
        }
      }
      setSaveSuccess('Datos guardados exitosamente');
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Error al guardar los cambios.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = (cls: Class) => {
    setClassToDelete(cls);
    setIsDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (classToDelete) {
      const deletedClassId = classToDelete.class_id;
      try {
        await deleteClass(deletedClassId);
        setClasses((prev) => prev.filter((c) => c.class_id !== deletedClassId));
        setIsDeleteModalOpen(false);
        setClassToDelete(null);
      } catch (error) {
        console.error('Error deleting class:', error);
      }
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!newClass.title.trim()) errors.title = 'El título de la clase es requerido';
    if (!newClass.description.trim())
      errors.description = 'La descripción de la clase es requerida';
    if (newClass.url_youtube.trim() && !isValidYoutubeWatchUrl(newClass.url_youtube)) {
      errors.url_youtube =
        'El enlace debe ser un video de YouTube válido (youtube.com/watch o youtu.be)';
    }
    setCreateClassErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsCreating(true);
    try {
      const created = await createClass({
        course_id: courseId,
        title: newClass.title,
        description: newClass.description,
        ...(newClass.url_youtube.trim() && { url_youtube: newClass.url_youtube.trim() }),
      });

      setClasses((prev) => [...prev, created]);
      setIsCreateModalOpen(false);
      setNewClass({ title: '', description: '', url_youtube: '' });
      setCreateClassErrors({});
      void loadData({ preserveFormDraft: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error al crear la clase';
      setCreateClassErrors(mapClassFieldErrors(message));
    } finally {
      setIsCreating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#111514] text-white font-sans flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#157347] mx-auto"></div>
          <p className="mt-4 text-white/50">Cargando...</p>
        </div>
      </div>
    );
  }

  const activeCoverUrl =
    selectedCoverPreview || getStorageImageUrl(courseInfo?.url_image);
  const hasCoverError = Boolean(activeCoverUrl) && failedCoverSrc === activeCoverUrl;

  return (
    <div className="min-h-screen bg-background-secondary text-white font-sans">
      <div className="flex min-h-[calc(100vh-70px)]">
        <AdminSidebar />

        <div className="min-w-0 flex-1 overflow-x-hidden px-4 py-8 lg:px-10 bg-background">
          <div className="max-w-[1600px] mx-auto space-y-8">
            {/* Encabezado con breadcrumb */}
            <div>
              <div className="text-sm text-white/50 mb-4 flex items-center gap-2">
                <Link
                  href="/admin/cursos"
                  className="hover:text-white transition-colors flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Cursos
                </Link>
                <span>/</span>
                <span className="text-white">{courseInfo?.name}</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                    Administrar curso
                  </h1>
                  <p className="mt-1 text-sm text-white/50">
                    Edita la información general y gestiona las clases del curso.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href="/admin/cursos"
                    className="rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white hover:bg-white/5 transition-colors text-center"
                  >
                    Volver a cursos
                  </Link>
                  <button
                    onClick={handleSaveCourse}
                    disabled={isSaving}
                    className="rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSaving ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </div>
              {saveError && <p className="mt-2 text-sm text-red-400">{saveError}</p>}
              {saveSuccess && (
                <p className="mt-2 text-sm text-[#45D483]">{saveSuccess}</p>
              )}
            </div>

            {/* Información del Curso (inline edit) */}
            <section className="rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6">
              <h2 className="text-lg font-bold text-white mb-6">Información general</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Nombre del curso
                  </label>
                  <input
                    type="text"
                    maxLength={COURSE_LIMITS.name}
                    value={courseFormData.name}
                    onChange={(e) =>
                      setCourseFormData({ ...courseFormData, name: e.target.value })
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                  />
                  <p className="mt-1 text-right text-xs text-white/40">
                    {courseFormData.name.length}/{COURSE_LIMITS.name}
                  </p>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Código
                  </label>
                  <input
                    type="text"
                    maxLength={COURSE_LIMITS.course_code}
                    value={courseFormData.course_code}
                    onChange={(e) =>
                      setCourseFormData({
                        ...courseFormData,
                        course_code: e.target.value.toUpperCase(),
                      })
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Nombre del profesor
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Carlos"
                    maxLength={COURSE_LIMITS.teacher}
                    value={courseFormData.teacher_name}
                    onChange={(e) =>
                      setCourseFormData({
                        ...courseFormData,
                        teacher_name: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Apellido del profesor
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: López"
                    maxLength={COURSE_LIMITS.teacher}
                    value={courseFormData.teacher_last_name}
                    onChange={(e) =>
                      setCourseFormData({
                        ...courseFormData,
                        teacher_last_name: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Enlace de Trikaweb
                  </label>
                  <input
                    type="url"
                    placeholder="https://trikaweb.ccunicode.org/..."
                    maxLength={COURSE_LIMITS.url_trikaweb}
                    value={courseFormData.url_trikaweb}
                    onChange={(e) =>
                      setCourseFormData({
                        ...courseFormData,
                        url_trikaweb: e.target.value,
                      })
                    }
                    onBlur={() =>
                      setCourseFormData((prev) => ({
                        ...prev,
                        url_trikaweb: sanitizeTrikawebUrl(prev.url_trikaweb),
                      }))
                    }
                    className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1.5 block text-sm font-normal text-white/85">
                    Descripción
                  </label>
                  <textarea
                    maxLength={COURSE_LIMITS.description}
                    value={courseFormData.description}
                    onChange={(e) =>
                      setCourseFormData({
                        ...courseFormData,
                        description: e.target.value,
                      })
                    }
                    rows={3}
                    className="w-full rounded-[10px] border border-[#2B332F] bg-[#131716] p-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 resize-none"
                  />
                  <p className="mt-1 text-right text-xs text-white/40">
                    {courseFormData.description.length}/{COURSE_LIMITS.description}
                  </p>
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="file"
                    className="mb-2 block text-sm font-normal text-white/85"
                  >
                    Portada del curso
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-5 rounded-xl border border-[#2B332F] bg-[#131716]/70 p-4">
                    <div className="relative aspect-video w-full sm:w-72 shrink-0 overflow-hidden rounded-lg border border-[#2B332F] bg-[#131716]">
                      {activeCoverUrl && !hasCoverError ? (
                        <>
                          <Image
                            src={activeCoverUrl}
                            alt={courseFormData.name || 'Portada del curso'}
                            fill
                            unoptimized
                            className="object-cover"
                            onError={() => setFailedCoverSrc(activeCoverUrl)}
                          />
                          <span
                            className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm ${
                              selectedCoverPreview
                                ? 'border border-[#145A42] bg-[#103C2D]/90 text-[#45D483]'
                                : 'bg-black/65 text-white/85'
                            }`}
                          >
                            {selectedCoverPreview ? 'Nueva portada' : 'Portada actual'}
                          </span>
                        </>
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-white/40">
                          <ImageOff className="h-7 w-7 text-white/25" />
                          <span className="text-xs">
                            {hasCoverError
                              ? 'No se pudo cargar la portada actual'
                              : 'Sin portada registrada'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <input
                        ref={coverInputRef}
                        type="file"
                        accept="image/jpeg,image/png"
                        id="file"
                        disabled={isSaving}
                        onChange={(e) => updateSelectedCover(e.target.files?.[0] ?? null)}
                        className="h-11 w-full bg-[#131716] py-2 px-4 cursor-pointer text-sm text-white outline-none rounded-lg border border-[#2B332F] file:mr-3 file:rounded-md file:border-0 file:bg-[#157347] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#1A8A56] disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <p className="text-xs text-white/45">
                        Formatos permitidos: PNG o JPEG (máx.{' '}
                        {MATERIAL_LIMITS.maxFileSizeLabel}). Deja vacío para conservar la
                        portada actual.
                      </p>
                      {courseFormData.file && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <span className="truncate text-xs text-[#45D483] max-w-xs">
                            Seleccionado: {courseFormData.file.name}
                          </span>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              updateSelectedCover(null);
                              if (coverInputRef.current) {
                                coverInputRef.current.value = '';
                              }
                            }}
                            className="text-xs text-white/50 hover:text-white underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Descartar selección
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Clases del curso */}
            <section className="rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-white">Clases del curso</h2>
                  <p className="mt-1 text-sm text-white/50">
                    Administra las clases y su contenido.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setCreateClassErrors({});
                    setIsCreateModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Crear clase
                </button>
              </div>

              {classes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center border-t border-[#2B332F]">
                  <BookOpen className="w-12 h-12 text-white/10 mb-4" />
                  <p className="text-lg font-medium text-white">
                    No hay clases registradas.
                  </p>
                  <p className="mt-1 text-sm text-white/50 max-w-sm">
                    Crea la primera clase para este curso.
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#2B332F] bg-[#131716] overflow-x-auto">
                  <table className="w-full table-fixed text-left border-collapse min-w-[600px]">
                    <colgroup>
                      <col />
                      <col className="w-44" />
                      <col className="w-28" />
                    </colgroup>
                    <thead>
                      <tr className="bg-[#151A17] border-b border-[#2B332F]">
                        <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45">
                          Título de la clase
                        </th>
                        <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45">
                          Fecha de creación
                        </th>
                        <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45 text-right">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {classes.map((cls) => (
                        <tr
                          key={cls.class_id}
                          className="border-b border-[#2B332F] last:border-b-0 hover:bg-white/[0.025] transition-colors"
                        >
                          <td className="px-5 py-4 text-sm font-semibold text-white [overflow-wrap:anywhere]">
                            {cls.title}
                          </td>
                          <td className="px-5 py-4 text-sm text-white/50">
                            {formatAdminDate(cls.class_creation_date)}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Link
                                href={`/admin/cursos/${courseId}/clases/${cls.class_id}`}
                                aria-label="Administrar clase"
                                title="Administrar clase y materiales"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/35 hover:bg-white/5 hover:text-[#13A47D] transition-colors"
                              >
                                <SquarePen className="w-4 h-4" />
                              </Link>
                              <button
                                onClick={() => confirmDelete(cls)}
                                type="button"
                                aria-label="Eliminar clase"
                                title="Eliminar clase"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/35 hover:bg-red-500/10 hover:text-red-400 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Modal Eliminar Clase */}
      {isDeleteModalOpen && classToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500">
              <Trash2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-white">Eliminar clase</h2>
            <p className="mt-2 text-sm text-white/70">
              ¿Deseas eliminar{' '}
              <span className="font-semibold text-white">
                &quot;{classToDelete.title}&quot;
              </span>
              ?
            </p>
            <p className="mt-1 text-sm text-white/50">Esta acción no podrá deshacerse.</p>

            <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-3 w-full">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="w-full sm:w-auto rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                type="button"
                className="w-full sm:w-auto rounded-[10px] bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
              >
                Eliminar clase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear Clase */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-white">Crear nueva clase</h2>
            <p className="mt-1 text-sm text-white/50">
              Agrega una clase al temario del curso.
            </p>
            {createClassErrors.general && (
              <p className="mt-3 text-sm text-red-400">{createClassErrors.general}</p>
            )}

            <form onSubmit={handleCreateClass} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-normal text-white/85">
                  Título de la clase <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  maxLength={CLASS_LIMITS.title}
                  placeholder="Ej: Estructuras de control"
                  value={newClass.title}
                  onChange={(e) => setNewClass({ ...newClass, title: e.target.value })}
                  className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                />
                <p className="mt-1 text-right text-xs text-white/40">
                  {newClass.title.length}/{CLASS_LIMITS.title}
                </p>
                {createClassErrors.title && (
                  <p className="mt-1 text-xs text-red-400">{createClassErrors.title}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-normal text-white/85">
                  Descripción <span className="text-red-400">*</span>
                </label>
                <textarea
                  maxLength={CLASS_LIMITS.description}
                  placeholder="Explica brevemente de qué trata esta clase..."
                  value={newClass.description}
                  onChange={(e) =>
                    setNewClass({ ...newClass, description: e.target.value })
                  }
                  rows={3}
                  className="w-full rounded-[10px] border border-[#2B332F] bg-[#131716] p-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 resize-none"
                />
                <p className="mt-1 text-right text-xs text-white/40">
                  {newClass.description.length}/{CLASS_LIMITS.description}
                </p>
                {createClassErrors.description && (
                  <p className="mt-1 text-xs text-red-400">
                    {createClassErrors.description}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-normal text-white/85">
                  Enlace de video <span className="text-white/35">(opcional)</span>
                </label>
                <input
                  type="text"
                  maxLength={CLASS_LIMITS.url_youtube}
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={newClass.url_youtube}
                  onChange={(e) =>
                    setNewClass({ ...newClass, url_youtube: e.target.value })
                  }
                  className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#131716] px-4 text-sm text-white outline-none focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20"
                />
                {createClassErrors.url_youtube && (
                  <p className="mt-1 text-xs text-red-400">
                    {createClassErrors.url_youtube}
                  </p>
                )}
              </div>

              <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-[#2B332F]">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateModalOpen(false);
                    setNewClass({ title: '', description: '', url_youtube: '' });
                  }}
                  className="w-full sm:w-auto rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    isCreating || !newClass.title.trim() || !newClass.description.trim()
                  }
                  className="w-full sm:w-auto rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isCreating ? 'Creando...' : 'Crear clase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
