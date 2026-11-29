'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, Folder, Plus, SquarePen, Trash2, BookOpen } from 'lucide-react';

import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { Category } from '@/interfaces/category.interface';
import {
  getAdminCategories,
  deleteCategory,
} from '@/services/categories.service';
import { formatAdminDate } from '@/services/general.service';
import CreateCategoryModal from '@/components/categories/create-category-modal';

export default function AdminCategoriasPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalCategories, setTotalCategories] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load categories on search query or page change with debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      loadCategories();
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, currentPage, itemsPerPage]);

  const loadCategories = async () => {
    setIsLoading(true);
    const result = await getAdminCategories(
      searchQuery,
      currentPage,
      itemsPerPage,
    );
    setCategories(result.data);
    setTotalCategories(result.total);
    setTotalPages(result.totalPages);
    setIsLoading(false);
  };

  const confirmDelete = (cat: Category) => {
    setCategoryToDelete(cat);
    setIsDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;

    setIsDeleting(true);
    try {
      await deleteCategory(categoryToDelete.category_id);
      setIsDeleteModalOpen(false);
      setCategoryToDelete(null);
      await loadCategories();
    } catch (error) {
      console.error('Error deleting category:', error);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-background-secondary text-white font-sans min-h-screen">
      <div className="flex flex-1">
        <AdminSidebar />
        <main className="flex-1 bg-background overflow-x-hidden px-4 py-8 lg:px-10">
          <div className="max-w-[1600px] mx-auto">
            {/* Encabezado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                  Administración de Categorías
                </h1>
                <p className="mt-1 text-sm text-white/50">
                  Gestiona las áreas temáticas y clasificaciones de los cursos.
                </p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] focus:outline-none focus:ring-2 focus:ring-[#1A8A56]/40 transition-colors duration-200 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                Crear categoría
              </button>
            </div>

            {/* Tarjeta de resumen */}
            <div className="mt-8 flex items-center gap-4 w-full max-w-sm rounded-2xl border border-[#2B332F] bg-[#1A201D] p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#123D30] text-[#13A47D]">
                <Folder className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-white/55">
                  Categorías registradas
                </p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {totalCategories}
                </p>
                <p className="mt-1 text-sm text-white/40">Total en el catálogo</p>
              </div>
            </div>

            {/* Barra de herramientas / buscador */}
            <div className="mt-8">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Buscar por nombre de categoría..."
                  className="h-11 w-full rounded-[10px] border border-[#2B332F] bg-[#1A201D] pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#157347] focus:ring-2 focus:ring-[#157347]/20 transition-colors duration-200"
                />
              </div>
            </div>

            {/* Tabla de categorías */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-[#2B332F] bg-[#1A201D] overflow-x-auto">
              {isLoading ? (
                <div className="py-16 text-center text-sm text-white/50">
                  Cargando categorías...
                </div>
              ) : categories.length > 0 ? (
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="bg-[#151A17] border-b border-[#2B332F]">
                      <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45">
                        Nombre
                      </th>
                      <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45">
                        Descripción
                      </th>
                      <th className="px-5 py-4 text-xs font-medium uppercase tracking-wide text-white/45 text-center">
                        Cursos asociados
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
                    {categories.map((cat) => (
                      <tr
                        key={cat.category_id}
                        className="border-b border-[#2B332F] last:border-b-0 hover:bg-white/[0.025] transition-colors duration-200 group"
                      >
                        <td className="px-5 py-4 min-w-[200px]">
                          <p className="text-sm font-semibold text-white">
                            {cat.name}
                          </p>
                        </td>
                        <td className="px-5 py-4 max-w-[350px]">
                          <p className="text-sm text-white/70 line-clamp-2">
                            {cat.description || 'Sin descripción'}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#123D30] text-[#13A47D] border border-[#1A6B50]/40">
                            <BookOpen className="w-3.5 h-3.5" />
                            {cat._count?.courses ?? 0}{' '}
                            {cat._count?.courses === 1 ? 'curso' : 'cursos'}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className="text-sm text-white/55">
                            {formatAdminDate(cat.creation_date)}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/admin/categorias/${cat.category_id}`}
                              aria-label="Gestionar categoría"
                              title="Gestionar categoría y cursos"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/35 hover:bg-white/5 hover:text-[#13A47D] transition-colors duration-200"
                            >
                              <SquarePen className="w-4 h-4" />
                            </Link>
                            <button
                              onClick={() => confirmDelete(cat)}
                              type="button"
                              aria-label="Eliminar categoría"
                              title="Eliminar categoría"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/35 hover:bg-red-500/10 hover:text-red-400 transition-colors duration-200 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                  <Folder className="w-12 h-12 text-white/10 mb-4" />
                  <p className="text-lg font-medium text-white">
                    No hay categorías registradas.
                  </p>
                  <p className="mt-1 text-sm text-white/50 max-w-sm">
                    {searchQuery
                      ? 'No se encontraron categorías que coincidan con la búsqueda.'
                      : 'Crea la primera categoría para organizar los cursos de la plataforma.'}
                  </p>
                  {!searchQuery && (
                    <button
                      onClick={() => setIsCreateModalOpen(true)}
                      className="mt-6 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#157347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A8A56] transition-colors duration-200 cursor-pointer"
                    >
                      Crear primera categoría
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Paginación */}
            {totalCategories > 0 && (
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4 text-sm text-white/50">
                  <span>
                    Mostrando {(currentPage - 1) * itemsPerPage + 1}–
                    {Math.min(currentPage * itemsPerPage, totalCategories)} de{' '}
                    {totalCategories} categorías
                  </span>
                  <label className="inline-flex items-center gap-2">
                    <select
                      aria-label="Categorías por página"
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="bg-transparent border border-[#2B332F] rounded-md px-2 py-1 outline-none focus:border-[#157347] cursor-pointer"
                    >
                      <option value="5" className="bg-[#1A201D] text-white">
                        5
                      </option>
                      <option value="10" className="bg-[#1A201D] text-white">
                        10
                      </option>
                      <option value="25" className="bg-[#1A201D] text-white">
                        25
                      </option>
                      <option value="50" className="bg-[#1A201D] text-white">
                        50
                      </option>
                    </select>
                    <span>por pág.</span>
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium ${currentPage === 1 ? 'text-white/30 cursor-not-allowed' : 'text-white/50 hover:bg-white/5 hover:text-white transition-colors cursor-pointer'}`}
                  >
                    Anterior
                  </button>

                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                      key={i + 1}
                      onClick={() => setCurrentPage(i + 1)}
                      className={`w-8 h-8 rounded-md flex items-center justify-center text-sm font-medium cursor-pointer transition-colors ${currentPage === i + 1 ? 'bg-[#153D30] text-white border border-[#1A6B50]' : 'text-white/50 hover:bg-white/5 hover:text-white'}`}
                    >
                      {i + 1}
                    </button>
                  ))}

                  <button
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={currentPage >= totalPages}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium ${currentPage >= totalPages ? 'text-white/30 cursor-not-allowed' : 'text-white/50 hover:bg-white/5 hover:text-white transition-colors cursor-pointer'}`}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Modal Crear Categoría */}
      {isCreateModalOpen && (
        <CreateCategoryModal
          setIsCreateModalOpen={setIsCreateModalOpen}
          loadCategories={loadCategories}
        />
      )}

      {/* Modal Eliminar Categoría */}
      {isDeleteModalOpen && categoryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#2B332F] bg-[#1A201D] p-6 shadow-2xl text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500">
              <Trash2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-white">Eliminar categoría</h2>
            <p className="mt-2 text-sm text-white/70">
              ¿Deseas eliminar la categoría{' '}
              <span className="font-semibold text-white">
                &quot;{categoryToDelete.name}&quot;
              </span>
              ?
            </p>
            <p className="mt-2 text-xs text-white/50">
              Los cursos asociados a esta categoría no se eliminarán.
            </p>

            <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-3 w-full">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsDeleteModalOpen(false)}
                className="w-full sm:w-auto rounded-[10px] border border-[#2B332F] bg-transparent px-5 py-2.5 text-sm font-medium text-white/65 hover:bg-white/5 hover:text-white transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                type="button"
                disabled={isDeleting}
                className="w-full sm:w-auto rounded-[10px] bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 focus:ring-2 focus:ring-red-500/40 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'Eliminando...' : 'Eliminar categoría'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
