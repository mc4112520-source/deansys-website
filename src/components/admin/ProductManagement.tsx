import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  Upload,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Package,
  Eye,
  EyeOff
} from 'lucide-react';
import { ProductSpec } from '../../types';
import {
  AdminCatalogProduct,
  fetchAdminProducts,
  saveAdminProduct,
  setAdminProductActive,
  deleteAdminProduct,
  uploadCatalogImage,
  validateCatalogImageFile
} from '../../services/adminCatalogService';
import { SafeImage } from '../common/SafeImage';

interface ProductManagementProps {
  onCatalogChanged: () => Promise<void>;
}

type VisibilityFilter = 'all' | 'active' | 'inactive';

const DEFAULT_CATEGORIES = [
  'Hydraulic Systems',
  'Special Purpose Machines',
  'Power Transmission',
  'Precision Components',
  'Industrial Components',
  'Custom Assemblies'
];

export const ProductManagement: React.FC<ProductManagementProps> = ({ onCatalogChanged }) => {
  const [products, setProducts] = useState<AdminCatalogProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [editingOriginalImage, setEditingOriginalImage] = useState<string | undefined>(undefined);
  const [editingGallery, setEditingGallery] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [specifications, setSpecifications] = useState<ProductSpec[]>([{ label: '', value: '' }]);
  const [featuresText, setFeaturesText] = useState('');
  const [applicationsText, setApplicationsText] = useState('');
  const [cadFormatsText, setCadFormatsText] = useState('STEP AP242, AutoCAD 2D DWG, 3D PDF');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<AdminCatalogProduct | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const res = await fetchAdminProducts();
    if (res.error) {
      setLoadError(res.error);
    }
    setProducts(res.products);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Clean up local object URL on unmount or change
  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const openAddModal = () => {
    setEditingId(undefined);
    setEditingOriginalImage(undefined);
    setEditingGallery([]);
    setName('');
    setCategory(DEFAULT_CATEGORIES[0]);
    setShortDescription('');
    setFullDescription('');
    setImageUrl('');
    setPendingImageFile(null);
    setPreviewUrl('');
    setSpecifications([{ label: 'Material', value: '' }]);
    setFeaturesText('');
    setApplicationsText('');
    setCadFormatsText('STEP AP242, AutoCAD 2D DWG, 3D PDF');
    setSortOrder(products.length + 1);
    setIsActive(true);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsEditorOpen(true);
  };

  const openEditModal = (product: AdminCatalogProduct) => {
    setEditingId(product.id);
    setEditingOriginalImage(product.image);
    setEditingGallery(product.gallery || [product.image]);
    setName(product.name);
    setCategory(product.category);
    setShortDescription(product.shortDescription);
    setFullDescription(product.fullDescription);
    setImageUrl(product.image);
    setPendingImageFile(null);
    setPreviewUrl(product.image);
    setSpecifications(
      product.specifications.length > 0 ? product.specifications : [{ label: '', value: '' }]
    );
    setFeaturesText(product.features.join('\n'));
    setApplicationsText(product.applications.join('\n'));
    setCadFormatsText(product.cadFormatsAvailable.join(', '));
    setSortOrder(product.sortOrder ?? 0);
    setIsActive(product.isActive);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsEditorOpen(true);
  };

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const val = validateCatalogImageFile(file);
    if (!val.valid) {
      setFormError(val.error || 'Invalid image file.');
      e.target.value = '';
      return;
    }

    if (previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setFormError(null);
  };

  const clearPendingImageFile = () => {
    if (previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingImageFile(null);
    setPreviewUrl(imageUrl);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageUrlChange = (val: string) => {
    setImageUrl(val);
    if (!pendingImageFile) {
      setPreviewUrl(val);
    }
  };

  const handleSpecChange = (idx: number, field: 'label' | 'value', val: string) => {
    setSpecifications((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const addSpecRow = () => {
    setSpecifications((prev) => [...prev, { label: '', value: '' }]);
  };

  const removeSpecRow = (idx: number) => {
    setSpecifications((prev) =>
      prev.length <= 1 ? [{ label: '', value: '' }] : prev.filter((_, i) => i !== idx)
    );
  };

  const handleToggleActive = async (product: AdminCatalogProduct) => {
    const nextActive = !product.isActive;
    setTogglingId(product.id);
    setBanner(null);

    const res = await setAdminProductActive(product.id, nextActive);
    if (res.success) {
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, isActive: nextActive } : item))
      );
      setBanner({
        type: 'success',
        text: nextActive
          ? `Product "${product.name}" is now ACTIVE on the live public website.`
          : `Product "${product.name}" has been DEACTIVATED and hidden from the public website.`
      });
      await onCatalogChanged();
    } else {
      setBanner({
        type: 'error',
        text: res.error || 'Could not update product status.'
      });
    }
    setTogglingId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Product Name is required.');
      return;
    }
    if (!category.trim()) {
      setFormError('Product Category is required.');
      return;
    }
    if (!shortDescription.trim()) {
      setFormError('Short Description is required.');
      return;
    }
    if (!pendingImageFile && !imageUrl.trim()) {
      setFormError('Please upload a product image or provide an image URL.');
      return;
    }

    setIsSaving(true);
    try {
      let finalImageUrl = imageUrl.trim();

      if (pendingImageFile) {
        const uploadRes = await uploadCatalogImage('products', pendingImageFile);
        if (!uploadRes.publicUrl) {
          setFormError(uploadRes.error || 'Image upload failed.');
          setIsSaving(false);
          return;
        }
        finalImageUrl = uploadRes.publicUrl;
      }

      const cleanFeatures = featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanApps = applicationsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanCad = cadFormatsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await saveAdminProduct({
        id: editingId,
        name,
        category,
        shortDescription,
        fullDescription: fullDescription.trim() || shortDescription.trim(),
        image: finalImageUrl,
        gallery: editingId ? editingGallery : [finalImageUrl],
        specifications,
        features: cleanFeatures,
        applications: cleanApps,
        cadFormatsAvailable: cleanCad,
        isPlaceholder: false,
        sortOrder: Number(sortOrder) || 0,
        isActive,
        previousImageUrl: editingOriginalImage
      });

      if (!res.success) {
        setFormError(res.error || 'Could not save product.');
        setIsSaving(false);
        return;
      }

      setIsEditorOpen(false);
      setBanner({
        type: 'success',
        text: editingId
          ? `Product "${name}" updated in Supabase and synced to the public website.`
          : `New product "${name}" added to Supabase and published to the website.`
      });
      await loadProducts();
      await onCatalogChanged();
    } catch (err: any) {
      setFormError(err?.message || 'Unexpected error while saving product.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setBanner(null);

    const urlsToClean = [deleteTarget.image, ...(deleteTarget.gallery || [])];
    const res = await deleteAdminProduct(deleteTarget.id, urlsToClean);
    if (res.success) {
      setBanner({
        type: 'success',
        text: `Product "${deleteTarget.name}" has been permanently deleted from Supabase.`
      });
      setDeleteTarget(null);
      await loadProducts();
      await onCatalogChanged();
    } else {
      setBanner({
        type: 'error',
        text: res.error || 'Failed to delete product.'
      });
      setDeleteTarget(null);
    }
    setIsDeleting(false);
  };

  const activeCount = products.filter((p) => p.isActive).length;
  const inactiveCount = products.length - activeCount;

  const filteredProducts = products.filter((p) => {
    if (visibilityFilter === 'active' && !p.isActive) return false;
    if (visibilityFilter === 'inactive' && p.isActive) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.shortDescription.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-navy-950">
            Products Management
          </h1>
          <p className="text-sm text-metallic-600 mt-0.5">
            Add, edit, activate/deactivate, or delete products live on the public DEANSYS website.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadProducts}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-metallic-300 hover:border-navy-800 text-navy-900 text-xs font-mono font-semibold uppercase rounded-lg shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-400 text-navy-950 text-xs font-mono font-bold uppercase rounded-lg shadow transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Load Error */}
      {loadError && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-3 text-xs">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Catalog Database Notice</p>
            <p className="mt-0.5 text-amber-900">{loadError}</p>
          </div>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="bg-white rounded-xl p-4 border border-metallic-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-metallic-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products by name, category, or description..."
            className="w-full pl-10 pr-4 py-2 rounded-lg bg-surface-light border border-metallic-300 text-sm focus:outline-none focus:bg-white focus:border-navy-800"
          />
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${products.length})` },
              { id: 'active', label: `Active (${activeCount})` },
              { id: 'inactive', label: `Inactive (${inactiveCount})` }
            ] as { id: VisibilityFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVisibilityFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-colors border ${
                visibilityFilter === tab.id
                  ? 'bg-navy-900 text-orange-400 border-navy-900'
                  : 'bg-surface-light text-metallic-600 hover:text-navy-900 border-metallic-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product Cards Grid */}
      {isLoading ? (
        <div className="bg-white rounded-xl p-12 border border-metallic-200 text-center text-sm text-metallic-500 flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
          <span>Loading live products from Supabase...</span>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-xl p-12 border border-metallic-200 text-center space-y-3">
          <Package className="w-10 h-10 text-metallic-300 mx-auto" />
          <p className="text-sm text-metallic-600">
            {products.length === 0 ? (
              <>
                No products found in Supabase. Click <strong>Add Product</strong> to publish your first product.
              </>
            ) : (
              'No products match your current search or visibility filter.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredProducts.map((product) => {
            const isToggling = togglingId === product.id;
            return (
              <div
                key={product.id}
                className={`bg-white rounded-xl border shadow-sm overflow-hidden flex flex-col justify-between transition-opacity ${
                  product.isActive ? 'border-metallic-200' : 'border-metallic-300 opacity-85'
                }`}
              >
                <div>
                  <div className="relative h-44 bg-navy-950 overflow-hidden">
                    <SafeImage
                      src={product.image}
                      alt={product.name}
                      fallbackTitle={product.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 bg-navy-900/90 text-orange-400 font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded border border-navy-700">
                      {product.category}
                    </span>
                    <span
                      className={`absolute top-3 right-3 font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded shadow ${
                        product.isActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {product.isActive ? 'Active • Live' : 'Inactive • Hidden'}
                    </span>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <h3 className="font-bold font-display text-base text-navy-950 line-clamp-1">
                      {product.name}
                    </h3>
                    <p className="text-xs text-metallic-600 line-clamp-2 leading-relaxed">
                      {product.shortDescription}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono text-metallic-500 pt-1">
                      <span>{product.specifications.length} Technical Spec(s)</span>
                      <span>Order #{product.sortOrder}</span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3.5 bg-surface-light border-t border-metallic-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(product)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-mono font-bold uppercase rounded transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-orange-400" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => handleToggleActive(product)}
                    title={
                      product.isActive
                        ? 'Deactivate and hide from public website'
                        : 'Activate and publish on public website'
                    }
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-mono font-bold uppercase rounded border transition-colors ${
                      product.isActive
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                        : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border-emerald-200 hover:border-emerald-600'
                    }`}
                  >
                    {isToggling ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : product.isActive ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{product.isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(product)}
                    title="Permanently delete product"
                    aria-label={`Delete ${product.name}`}
                    className="inline-flex items-center justify-center p-2 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 text-xs font-mono font-bold uppercase rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => !isSaving && setIsEditorOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden border border-metallic-200 text-navy-900 max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-navy-900 text-white px-6 py-4 flex items-center justify-between border-b border-navy-800 flex-shrink-0">
              <h2 className="text-lg font-bold font-display">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded text-metallic-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 sm:p-7 overflow-y-auto space-y-5 flex-1">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Image Upload & Live Preview */}
              <div className="bg-surface-light p-4 rounded-xl border border-metallic-200 space-y-3">
                <label className="block text-xs font-mono uppercase font-bold text-navy-900">
                  Product Image &amp; Live Preview (Uploads to Supabase catalog-images) *
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-5 relative h-36 rounded-lg overflow-hidden bg-navy-950 border border-metallic-300">
                    {previewUrl ? (
                      <SafeImage
                        src={previewUrl}
                        alt="Product preview"
                        fallbackTitle={name || 'Product Image Preview'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs font-mono text-metallic-400">
                        No image selected
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-7 space-y-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      onChange={handleImageFileSelect}
                      className="hidden"
                      id="product-image-upload"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="product-image-upload"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-mono font-bold uppercase rounded-lg cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-orange-400" />
                        <span>Upload Image (PNG/JPG/WebP)</span>
                      </label>

                      {pendingImageFile && (
                        <button
                          type="button"
                          onClick={clearPendingImageFile}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-metallic-300 text-[11px] font-mono text-metallic-700 hover:text-red-600"
                        >
                          <X className="w-3 h-3" />
                          <span>Clear File</span>
                        </button>
                      )}
                    </div>

                    {pendingImageFile ? (
                      <p className="text-[11px] font-mono text-emerald-700">
                        Selected for upload: {pendingImageFile.name} ({(pendingImageFile.size / 1024).toFixed(0)} KB)
                      </p>
                    ) : (
                      <p className="text-[11px] text-metallic-500">
                        Or paste a hosted image URL directly:
                      </p>
                    )}

                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => handleImageUrlChange(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Heavy-Duty Hydraulic Cylinder"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Category *
                  </label>
                  <input
                    type="text"
                    list="deansys-product-categories"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Select or type category"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                  />
                  <datalist id="deansys-product-categories">
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  Short Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="1-2 sentence summary shown on product cards"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  Full Technical Description
                </label>
                <textarea
                  rows={3}
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  placeholder="Detailed engineering overview shown in Product Details modal"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                />
              </div>

              {/* Technical Specifications Editor */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-mono uppercase font-bold text-navy-900">
                    Technical Specifications
                  </label>
                  <button
                    type="button"
                    onClick={addSpecRow}
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold text-orange-600 hover:text-orange-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Specification</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {specifications.map((spec, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={spec.label}
                        onChange={(e) => handleSpecChange(idx, 'label', e.target.value)}
                        placeholder="Spec Name (e.g., Working Pressure)"
                        className="col-span-5 px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                      />
                      <input
                        type="text"
                        value={spec.value}
                        onChange={(e) => handleSpecChange(idx, 'value', e.target.value)}
                        placeholder="Value (e.g., 250 Bar)"
                        className="col-span-6 px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                      />
                      <button
                        type="button"
                        onClick={() => removeSpecRow(idx)}
                        className="col-span-1 p-2 text-metallic-400 hover:text-red-600 flex justify-center"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Key Features (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={featuresText}
                    onChange={(e) => setFeaturesText(e.target.value)}
                    placeholder="Feature 1&#10;Feature 2"
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Applications (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={applicationsText}
                    onChange={(e) => setApplicationsText(e.target.value)}
                    placeholder="Application 1&#10;Application 2"
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    CAD Formats (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={cadFormatsText}
                    onChange={(e) => setCadFormatsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-navy-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-metallic-300 text-orange-500 focus:ring-orange-500"
                />
                <span>Active — Show this product on the live public website</span>
              </label>

              <div className="pt-3 border-t border-metallic-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2.5 text-xs font-mono uppercase font-bold text-metallic-600 hover:text-navy-950"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-orange-500 hover:bg-orange-400 disabled:bg-orange-300 text-navy-950 font-mono text-xs font-bold uppercase rounded-lg shadow"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving to Supabase...</span>
                    </>
                  ) : (
                    <span>{editingId ? 'Save Changes' : 'Create Product'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !isDeleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-metallic-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold font-display text-navy-950">
              Delete Product?
            </h3>
            <p className="text-sm text-metallic-600">
              Are you sure you want to permanently delete{' '}
              <strong className="text-navy-950">{deleteTarget.name}</strong> from Supabase? This will remove it from the live public website immediately.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-mono uppercase font-bold text-metallic-600 hover:text-navy-900"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-mono font-bold uppercase rounded-lg shadow"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>Yes, Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
