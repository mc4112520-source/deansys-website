import { publicSupabase, isSupabaseConfigured, supabaseConfigErrorMessage } from '../lib/supabase';
import { Product, ProductSpec, ServiceItem } from '../types';

export interface DbProductRow {
  id: string;
  name: string;
  category: string;
  short_description: string;
  full_description: string;
  image: string;
  gallery: string[] | null;
  specifications: ProductSpec[] | null;
  applications: string[] | null;
  features: string[] | null;
  cad_formats_available: string[] | null;
  is_placeholder: boolean;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DbServiceRow {
  id: string;
  title: string;
  short_description: string;
  full_description: string;
  icon_name: string;
  image: string;
  features: string[] | null;
  deliverables: string[] | null;
  tools_used: string[] | null;
  turnaround_estimate: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export const mapDbRowToProduct = (row: DbProductRow): Product => ({
  id: row.id,
  name: row.name,
  category: row.category,
  shortDescription: row.short_description,
  fullDescription: row.full_description,
  image: row.image,
  gallery: Array.isArray(row.gallery) && row.gallery.length > 0 ? row.gallery : [row.image],
  specifications: Array.isArray(row.specifications) ? row.specifications : [],
  applications: Array.isArray(row.applications) ? row.applications : [],
  features: Array.isArray(row.features) ? row.features : [],
  cadFormatsAvailable: Array.isArray(row.cad_formats_available) ? row.cad_formats_available : [],
  isPlaceholder: Boolean(row.is_placeholder)
});

export const mapDbRowToService = (row: DbServiceRow): ServiceItem => ({
  id: row.id,
  title: row.title,
  shortDescription: row.short_description,
  fullDescription: row.full_description,
  iconName: row.icon_name || 'Box',
  image: row.image,
  features: Array.isArray(row.features) ? row.features : [],
  deliverables: Array.isArray(row.deliverables) ? row.deliverables : [],
  toolsUsed: Array.isArray(row.tools_used) ? row.tools_used : [],
  turnaroundEstimate: row.turnaround_estimate || '3-5 Business Days'
});

/**
 * Fetches active products directly from Supabase `public.products`.
 * Never falls back to hardcoded demo data.
 */
export const fetchPublicProducts = async (): Promise<{
  products: Product[];
  error: string | null;
}> => {
  if (!isSupabaseConfigured) {
    return {
      products: [],
      error:
        supabaseConfigErrorMessage ||
        'Live product catalog is unavailable because Supabase environment variables are not configured.'
    };
  }

  try {
    const { data, error } = await publicSupabase
      .from('products')
      .select(
        'id, name, category, short_description, full_description, image, gallery, specifications, applications, features, cad_formats_available, is_placeholder, sort_order, is_active, created_at, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return {
        products: [],
        error:
          error.code === '42P01' || error.code === 'PGRST205'
            ? 'Product catalog database table is not initialized yet.'
            : `Unable to load products right now (${error.message}).`
      };
    }

    return {
      products: ((data || []) as DbProductRow[]).map(mapDbRowToProduct),
      error: null
    };
  } catch (err: any) {
    return {
      products: [],
      error: err?.message || 'Network error while loading products from Supabase.'
    };
  }
};

/**
 * Fetches active services directly from Supabase `public.services`.
 * Never falls back to hardcoded demo data.
 */
export const fetchPublicServices = async (): Promise<{
  services: ServiceItem[];
  error: string | null;
}> => {
  if (!isSupabaseConfigured) {
    return {
      services: [],
      error:
        supabaseConfigErrorMessage ||
        'Live engineering services are unavailable because Supabase environment variables are not configured.'
    };
  }

  try {
    const { data, error } = await publicSupabase
      .from('services')
      .select(
        'id, title, short_description, full_description, icon_name, image, features, deliverables, tools_used, turnaround_estimate, sort_order, is_active, created_at, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return {
        services: [],
        error:
          error.code === '42P01' || error.code === 'PGRST205'
            ? 'Services catalog database table is not initialized yet.'
            : `Unable to load engineering services right now (${error.message}).`
      };
    }

    return {
      services: ((data || []) as DbServiceRow[]).map(mapDbRowToService),
      error: null
    };
  } catch (err: any) {
    return {
      services: [],
      error: err?.message || 'Network error while loading services from Supabase.'
    };
  }
};
