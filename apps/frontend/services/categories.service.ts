import { apiFetch } from '@/lib/api-client';
import {
  Category,
  CreateCategoryPayload,
  FetchCategoriesResponse,
  UpdateCategoryPayload,
} from '@/interfaces/category.interface';
import { throwApiError } from '@/lib/api-errors';

const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

/**
 * Obtener categorías públicas (para estudiantes o selectores)
 */
export async function getPublicCategories(): Promise<Category[]> {
  try {
    const response = await fetch(`${baseUrl}/categories`);
    if (!response.ok) {
      throw new Error('Error al obtener categorías');
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching public categories:', error);
    return [];
  }
}

/**
 * Obtener categorías administrativas con paginación y búsqueda
 */
export async function getAdminCategories(
  search: string = '',
  page: number = 1,
  limit: number = 10,
): Promise<FetchCategoriesResponse> {
  try {
    const params = new URLSearchParams();
    if (search.trim()) params.append('q', search.trim());
    params.append('page', String(page));
    params.append('limit', String(limit));

    const response = await apiFetch(`admin/categories?${params.toString()}`);
    if (!response.ok) {
      await throwApiError(response, 'Error al obtener categorías');
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching admin categories:', error);
    return { data: [], total: 0, page: 1, limit, totalPages: 1 };
  }
}

/**
 * Obtener detalle de una categoría por ID con sus cursos asociados
 */
export async function getAdminCategoryById(
  id: number | string,
): Promise<Category | null> {
  try {
    const response = await apiFetch(`admin/categories/${id}`);
    if (!response.ok) {
      await throwApiError(response, 'Error al obtener detalle de la categoría');
    }
    return await response.json();
  } catch (error) {
    console.error(`Error fetching category ${id}:`, error);
    return null;
  }
}

/**
 * Crear una nueva categoría
 */
export async function createCategory(
  payload: CreateCategoryPayload,
): Promise<Category> {
  const response = await apiFetch('admin/categories', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    await throwApiError(response, 'Error al crear la categoría');
  }

  return await response.json();
}

/**
 * Actualizar categoría existente y sincronizar cursos
 */
export async function updateCategory(
  id: number | string,
  payload: UpdateCategoryPayload,
): Promise<Category> {
  const response = await apiFetch(`admin/categories/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    await throwApiError(response, 'Error al actualizar la categoría');
  }

  return await response.json();
}

/**
 * Eliminar una categoría sin afectar los cursos existentes
 */
export async function deleteCategory(id: number | string): Promise<void> {
  const response = await apiFetch(`admin/categories/${id}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    await throwApiError(response, 'Error al eliminar la categoría');
  }
}
