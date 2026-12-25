import { supabase, isSupabaseConfigured, supabaseConfigErrorMessage } from '../lib/supabase';
import { Product, ProductSpec, ServiceItem } from '../types';
import { DbProductRow, DbServiceRow, mapDbRowToProduct, mapDbRowToService } from './catalogService';
import { getVerifiedAdminSession } from './adminAuthService';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/webp'];
const ALLOWED_IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'];
const CATALOG_BUCKET = 'catalog-images';
const PUBLIC_BUCKET_MARKER = `/storage/v1/object/public/${CATALOG_BUCKET}/`;

export interface AdminCatalogProduct extends Product {
  sortOrder: number;
  isActive: boolean;
}

export interface AdminCatalogService extends ServiceItem {
  sortOrder: number;
  isActive: boolean;
}

const slugify = (text: string): string => {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'item'}-${suffix}`;
};

/**
 * Ensures the caller holds a valid, active DEANSYS admin session
 * (`public.admin_users.is_active = true`) before any admin catalog read/write.
 */
const requireVerifiedAdmin = async (): Promise<{ authorized: boolean; error?: string }> => {
  if (!isSupabaseConfigured) {
    return {
      authorized: false,
      error: supabaseConfigErrorMessage || 'Supabase is not configured.'
    };
  }

  const { authorized, adminUser, error } = await getVerifiedAdminSession();
  if (!authorized || !adminUser) {
    return {
      authorized: false,
      error: error || 'Admin session expired or unauthorized. Please sign in again.'
    };
  }

  return { authorized: true };
};

/**
 * Extracts internal `catalog-images` object path if the URL belongs to this project's bucket.
 */
const extractCatalogStoragePath = (url?: string | null): string | null => {
  if (!url) return null;
  const idx = url.indexOf(PUBLIC_BUCKET_MARKER);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + PUBLIC_BUCKET_MARKER.length).split('?')[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
};

/**
 * Best-effort cleanup of replaced or deleted images in `catalog-images`.
 * Never throws or blocks primary database mutations.
 */
const tryCleanupCatalogImages = async (urls: Array<string | undefined | null>): Promise<void> => {
  try {
    const paths = Array.from(
      new Set(
        urls
          .map((u) => extractCatalogStoragePath(u))
          .filter((p): p is string => Boolean(p))
      )
    );
    if (paths.length > 0) {
      await supabase.storage.from(CATALOG_BUCKET).remove(paths);
    }
  } catch {
    // Ignore storage cleanup errors so DB updates always succeed cleanly
  }
};

export const validateCatalogImageFile = (file: File): { valid: boolean; error?: string } => {
  if (!file || file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Image exceeds 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`
    };
  }
  const lower = file.name.toLowerCase();
  if (!ALLOWED_IMAGE_EXT.some((ext) => lower.endsWith(ext))) {
    return {
      valid: false,
      error: 'Unsupported image format. Please use PNG, JPG, or WebP.'
    };
  }
  if (!file.type || !ALLOWED_IMAGE_MIME.includes(file.type.toLowerCase())) {
    return {
      valid: false,
      error: 'Invalid image MIME type. Only PNG, JPEG, and WebP images are permitted.'
    };
  }
  return { valid: true };
};

/**
 * Uploads a product or service image to the admin-managed `catalog-images` bucket
 * and returns its public read URL.
 */
export const uploadCatalogImage = async (
  folder: 'products' | 'services',
  file: File
): Promise<{ publicUrl: string | null; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { publicUrl: null, error: auth.error };
  }

  const validation = validateCatalogImageFile(file);
  if (!validation.valid) {
    return { publicUrl: null, error: validation.error };
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const rand = Math.random().toString(36).slice(2, 6);
  const path = `${folder}/${Date.now()}_${rand}_${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(CATALOG_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false
    });

  if (uploadError) {
    return {
      publicUrl: null,
      error: `Image upload to catalog-images failed: ${uploadError.message}`
    };
  }

  const { data } = supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path);
  return { publicUrl: data.publicUrl };
};

// ==========================================
// PRODUCTS ADMIN CRUD & ACTIVATION
// ==========================================

export const fetchAdminProducts = async (): Promise<{
  products: AdminCatalogProduct[];
  error?: string;
}> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { products: [], error: auth.error };
  }

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    return {
      products: [],
      error:
        error.code === '42P01' || error.code === 'PGRST205'
          ? 'Products table is not created yet. Please run the Phase 3 Catalog SQL migration in Supabase.'
          : `Failed to load products: ${error.message}`
    };
  }

  const mapped = ((data || []) as DbProductRow[]).map((row) => ({
    ...mapDbRowToProduct(row),
    sortOrder: row.sort_order ?? 0,
    isActive: row.is_active ?? true
  }));

  return { products: mapped };
};

export interface ProductPayload {
  id?: string;
  name: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  image: string;
  gallery?: string[];
  specifications: ProductSpec[];
  applications: string[];
  features: string[];
  cadFormatsAvailable: string[];
  isPlaceholder?: boolean;
  sortOrder?: number;
  isActive?: boolean;
  previousImageUrl?: string;
}

export const saveAdminProduct = async (
  payload: ProductPayload
): Promise<{ success: boolean; id?: string; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const id = payload.id?.trim() || slugify(payload.name);
  const cleanImage = payload.image.trim();
  const baseGallery =
    payload.gallery && payload.gallery.length > 0
      ? payload.gallery.map((g) => g.trim()).filter(Boolean)
      : [cleanImage];

  const cleanGallery = [
    cleanImage,
    ...baseGallery.filter(
      (img) =>
        img !== cleanImage &&
        (!payload.previousImageUrl || img !== payload.previousImageUrl)
    )
  ];

  const dbRow = {
    id,
    name: payload.name.trim(),
    category: payload.category.trim(),
    short_description: payload.shortDescription.trim(),
    full_description: payload.fullDescription.trim(),
    image: cleanImage,
    gallery: cleanGallery,
    specifications: payload.specifications.filter((s) => s.label.trim() && s.value.trim()),
    applications: payload.applications.map((a) => a.trim()).filter(Boolean),
    features: payload.features.map((f) => f.trim()).filter(Boolean),
    cad_formats_available: payload.cadFormatsAvailable.map((c) => c.trim()).filter(Boolean),
    is_placeholder: Boolean(payload.isPlaceholder),
    sort_order: payload.sortOrder ?? 0,
    is_active: payload.isActive ?? true
  };

  const { data, error } = payload.id
    ? await supabase.from('products').update(dbRow).eq('id', id).select('id')
    : await supabase.from('products').insert([dbRow]).select('id');

  if (error) {
    return { success: false, error: `Could not save product: ${error.message}` };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Product save was rejected or no matching record was found in Supabase.'
    };
  }

  if (payload.previousImageUrl && payload.previousImageUrl !== cleanImage) {
    await tryCleanupCatalogImages([payload.previousImageUrl]);
  }

  return { success: true, id };
};

export const setAdminProductActive = async (
  productId: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const { data, error } = await supabase
    .from('products')
    .update({ is_active: isActive })
    .eq('id', productId)
    .select('id, is_active');

  if (error) {
    return {
      success: false,
      error: `Failed to update product visibility: ${error.message}`
    };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Unable to change product status. Record not found or unauthorized.'
    };
  }

  return { success: true };
};

export const deleteAdminProduct = async (
  productId: string,
  imageUrlsToClean: string[] = []
): Promise<{ success: boolean; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const { data, error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .select('id');

  if (error) {
    return { success: false, error: `Failed to delete product: ${error.message}` };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Product could not be deleted (record not found or insufficient permissions).'
    };
  }

  if (imageUrlsToClean.length > 0) {
    await tryCleanupCatalogImages(imageUrlsToClean);
  }

  return { success: true };
};

// ==========================================
// SERVICES ADMIN CRUD & ACTIVATION
// ==========================================

export const fetchAdminServices = async (): Promise<{
  services: AdminCatalogService[];
  error?: string;
}> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { services: [], error: auth.error };
  }

  const { data, error } = await supabase
    .from('services')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    return {
      services: [],
      error:
        error.code === '42P01' || error.code === 'PGRST205'
          ? 'Services table is not created yet. Please run the Phase 3 Catalog SQL migration in Supabase.'
          : `Failed to load services: ${error.message}`
    };
  }

  const mapped = ((data || []) as DbServiceRow[]).map((row) => ({
    ...mapDbRowToService(row),
    sortOrder: row.sort_order ?? 0,
    isActive: row.is_active ?? true
  }));

  return { services: mapped };
};

export interface ServicePayload {
  id?: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  iconName: string;
  image: string;
  features: string[];
  deliverables: string[];
  toolsUsed: string[];
  turnaroundEstimate: string;
  sortOrder?: number;
  isActive?: boolean;
  previousImageUrl?: string;
}

export const saveAdminService = async (
  payload: ServicePayload
): Promise<{ success: boolean; id?: string; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const id = payload.id?.trim() || slugify(payload.title);
  const cleanImage = payload.image.trim();

  const dbRow = {
    id,
    title: payload.title.trim(),
    short_description: payload.shortDescription.trim(),
    full_description: payload.fullDescription.trim(),
    icon_name: payload.iconName || 'Box',
    image: cleanImage,
    features: payload.features.map((f) => f.trim()).filter(Boolean),
    deliverables: payload.deliverables.map((d) => d.trim()).filter(Boolean),
    tools_used: payload.toolsUsed.map((t) => t.trim()).filter(Boolean),
    turnaround_estimate: payload.turnaroundEstimate.trim() || '3-5 Business Days',
    sort_order: payload.sortOrder ?? 0,
    is_active: payload.isActive ?? true
  };

  const { data, error } = payload.id
    ? await supabase.from('services').update(dbRow).eq('id', id).select('id')
    : await supabase.from('services').insert([dbRow]).select('id');

  if (error) {
    return { success: false, error: `Could not save service: ${error.message}` };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Service save was rejected or no matching record was found in Supabase.'
    };
  }

  if (payload.previousImageUrl && payload.previousImageUrl !== cleanImage) {
    await tryCleanupCatalogImages([payload.previousImageUrl]);
  }

  return { success: true, id };
};

export const setAdminServiceActive = async (
  serviceId: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const { data, error } = await supabase
    .from('services')
    .update({ is_active: isActive })
    .eq('id', serviceId)
    .select('id, is_active');

  if (error) {
    return {
      success: false,
      error: `Failed to update service visibility: ${error.message}`
    };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Unable to change service status. Record not found or unauthorized.'
    };
  }

  return { success: true };
};

export const deleteAdminService = async (
  serviceId: string,
  imageUrlToClean?: string
): Promise<{ success: boolean; error?: string }> => {
  const auth = await requireVerifiedAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const { data, error } = await supabase
    .from('services')
    .delete()
    .eq('id', serviceId)
    .select('id');

  if (error) {
    return { success: false, error: `Failed to delete service: ${error.message}` };
  }

  if (!data || data.length === 0) {
    return {
      success: false,
      error: 'Service could not be deleted (record not found or insufficient permissions).'
    };
  }

  if (imageUrlToClean) {
    await tryCleanupCatalogImages([imageUrlToClean]);
  }

  return { success: true };
};
