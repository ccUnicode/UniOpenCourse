export interface Category {
  category_id: number;
  name: string;
  description: string;
  creation_date: string;
  _count?: {
    courses: number;
  };
  courses?: {
    course_id: number;
    name: string;
    course_code: string;
    url_image: string;
    description: string;
  }[];
}

export interface CreateCategoryPayload {
  name: string;
  description: string;
}

export interface UpdateCategoryPayload {
  name?: string;
  description?: string;
  course_ids?: number[];
}

export interface FetchCategoriesResponse {
  data: Category[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
