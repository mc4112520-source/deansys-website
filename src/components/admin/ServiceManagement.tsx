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
  Wrench,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  AdminCatalogService,
  fetchAdminServices,
  saveAdminService,
  setAdminServiceActive,
  deleteAdminService,
  uploadCatalogImage,
  validateCatalogImageFile
} from '../../services/adminCatalogService';
import { SafeImage } from '../common/SafeImage';

interface ServiceManagementProps {
  onCatalogChanged: () => Promise<void>;
}

type VisibilityFilter = 'all' | 'active' | 'inactive';

const ICON_OPTIONS = [
  { value: 'Box', label: '3D Box / CAD Modeling' },
  { value: 'FilePenLine', label: 'Drawing / Blueprint Modification' },
  { value: 'Cpu', label: 'CNC / CAM Manufacturing' },
  { value: 'Cog', label: 'Special Purpose Machine' },
  { value: 'Activity', label: 'Hydraulics / Fluid Power' },
  { value: 'Layers', label: 'Part Standardization' }
];

export const ServiceManagement: React.FC<ServiceManagementProps> = ({ onCatalogChanged }) => {
  const [services, setServices] = useState<AdminCatalogService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [editingOriginalImage, setEditingOriginalImage] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [iconName, setIconName] = useState('Box');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [deliverablesText, setDeliverablesText] = useState('');
  const [toolsText, setToolsText] = useState('SolidWorks, AutoCAD Mechanical');
  const [turnaroundEstimate, setTurnaroundEstimate] = useState('3-5 Business Days');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<AdminCatalogService | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadServices = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const res = await fetchAdminServices();
    if (res.error) {
      setLoadError(res.error);
    }
    setServices(res.services);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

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
    setTitle('');
    setIconName('Box');
    setShortDescription('');
    setFullDescription('');
    setImageUrl('');
    setPendingImageFile(null);
    setPreviewUrl('');
    setFeaturesText('');
    setDeliverablesText('');
    setToolsText('SolidWorks, AutoCAD Mechanical');
    setTurnaroundEstimate('3-5 Business Days');
    setSortOrder(services.length + 1);
    setIsActive(true);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsEditorOpen(true);
  };

  const openEditModal = (svc: AdminCatalogService) => {
    setEditingId(svc.id);
    setEditingOriginalImage(svc.image);
    setTitle(svc.title);
    setIconName(svc.iconName || 'Box');
    setShortDescription(svc.shortDescription);
    setFullDescription(svc.fullDescription);
    setImageUrl(svc.image);
    setPendingImageFile(null);
    setPreviewUrl(svc.image);
    setFeaturesText(svc.features.join('\n'));
    setDeliverablesText(svc.deliverables.join('\n'));
    setToolsText(svc.toolsUsed.join(', '));
    setTurnaroundEstimate(svc.turnaroundEstimate);
    setSortOrder(svc.sortOrder ?? 0);
    setIsActive(svc.isActive);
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

  const handleToggleActive = async (svc: AdminCatalogService) => {
    const nextActive = !svc.isActive;
    setTogglingId(svc.id);
    setBanner(null);

    const res = await setAdminServiceActive(svc.id, nextActive);
    if (res.success) {
      setServices((prev) =>
        prev.map((item) => (item.id === svc.id ? { ...item, isActive: nextActive } : item))
      );
      setBanner({
        type: 'success',
        text: nextActive
          ? `Service "${svc.title}" is now ACTIVE on the live public website.`
          : `Service "${svc.title}" has been DEACTIVATED and hidden from the public website.`
      });
      await onCatalogChanged();
    } else {
      setBanner({
        type: 'error',
        text: res.error || 'Could not update service status.'
      });
    }
    setTogglingId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Service Title is required.');
      return;
    }
    if (!shortDescription.trim()) {
      setFormError('Short Description is required.');
      return;
    }
    if (!pendingImageFile && !imageUrl.trim()) {
      setFormError('Please upload a service image or provide an image URL.');
      return;
    }

    setIsSaving(true);
    try {
      let finalImageUrl = imageUrl.trim();

      if (pendingImageFile) {
        const uploadRes = await uploadCatalogImage('services', pendingImageFile);
        if (!uploadRes.publicUrl) {
          setFormError(uploadRes.error || 'Image upload failed.');
          setIsSaving(false);
          return;
        }
        finalImageUrl = uploadRes.publicUrl;
      }

      const res = await saveAdminService({
        id: editingId,
        title,
        iconName,
        shortDescription,
        fullDescription: fullDescription.trim() || shortDescription.trim(),
        image: finalImageUrl,
        features: featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
        deliverables: deliverablesText.split('\n').map((s) => s.trim()).filter(Boolean),
        toolsUsed: toolsText.split(',').map((s) => s.trim()).filter(Boolean),
        turnaroundEstimate,
        sortOrder: Number(sortOrder) || 0,
        isActive,
        previousImageUrl: editingOriginalImage
      });

      if (!res.success) {
        setFormError(res.error || 'Could not save service.');
        setIsSaving(false);
        return;
      }

      setIsEditorOpen(false);
      setBanner({
        type: 'success',
        text: editingId
          ? `Service "${title}" updated in Supabase and synced to the public website.`
          : `New service "${title}" added to Supabase and published to the website.`
      });
      await loadServices();
      await onCatalogChanged();
    } catch (err: any) {
      setFormError(err?.message || 'Unexpected error while saving service.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setBanner(null);

    const res = await deleteAdminService(deleteTarget.id, deleteTarget.image);
    if (res.success) {
      setBanner({
        type: 'success',
        text: `Service "${deleteTarget.title}" has been permanently deleted from Supabase.`
      });
      setDeleteTarget(null);
      await loadServices();
      await onCatalogChanged();
    } else {
      setBanner({
        type: 'error',
        text: res.error || 'Failed to delete service.'
      });
      setDeleteTarget(null);
    }
    setIsDeleting(false);
  };

  const activeCount = services.filter((s) => s.isActive).length;
  const inactiveCount = services.length - activeCount;

  const filteredServices = services.filter((s) => {
    if (visibilityFilter === 'active' && !s.isActive) return false;
    if (visibilityFilter === 'inactive' && s.isActive) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.shortDescription.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-navy-950">
            Services Management
          </h1>
          <p className="text-sm text-metallic-600 mt-0.5">
            Add, edit, activate/deactivate, or delete engineering services live on the public DEANSYS website.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadServices}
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
            <span>Add Service</span>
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
            placeholder="Search services by title or description..."
            className="w-full pl-10 pr-4 py-2 rounded-lg bg-surface-light border border-metallic-300 text-sm focus:outline-none focus:bg-white focus:border-navy-800"
          />
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${services.length})` },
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

      {/* Services Grid */}
      {isLoading ? (
        <div className="bg-white rounded-xl p-12 border border-metallic-200 text-center text-sm text-metallic-500 flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
          <span>Loading live services from Supabase...</span>
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="bg-white rounded-xl p-12 border border-metallic-200 text-center space-y-3">
          <Wrench className="w-10 h-10 text-metallic-300 mx-auto" />
          <p className="text-sm text-metallic-600">
            {services.length === 0 ? (
              <>
                No services found in Supabase. Click <strong>Add Service</strong> to publish one.
              </>
            ) : (
              'No services match your current search or visibility filter.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredServices.map((svc, idx) => {
            const isToggling = togglingId === svc.id;
            return (
              <div
                key={svc.id}
                className={`bg-white rounded-xl border shadow-sm overflow-hidden flex flex-col justify-between transition-opacity ${
                  svc.isActive ? 'border-metallic-200' : 'border-metallic-300 opacity-85'
                }`}
              >
                <div>
                  <div className="relative h-44 bg-navy-950 overflow-hidden">
                    <SafeImage
                      src={svc.image}
                      alt={svc.title}
                      fallbackTitle={svc.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 bg-navy-900/90 text-orange-400 font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded border border-navy-700">
                      SERVICE // {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`absolute top-3 right-3 font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded shadow ${
                        svc.isActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {svc.isActive ? 'Active • Live' : 'Inactive • Hidden'}
                    </span>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <h3 className="font-bold font-display text-base text-navy-950 line-clamp-1">
                      {svc.title}
                    </h3>
                    <p className="text-xs text-metallic-600 line-clamp-2 leading-relaxed">
                      {svc.shortDescription}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono text-metallic-500 pt-1">
                      <span className="truncate mr-2">Turnaround: {svc.turnaroundEstimate}</span>
                      <span className="flex-shrink-0">Order #{svc.sortOrder}</span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3.5 bg-surface-light border-t border-metallic-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(svc)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-mono font-bold uppercase rounded transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-orange-400" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => handleToggleActive(svc)}
                    title={
                      svc.isActive
                        ? 'Deactivate and hide from public website'
                        : 'Activate and publish on public website'
                    }
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-mono font-bold uppercase rounded border transition-colors ${
                      svc.isActive
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                        : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border-emerald-200 hover:border-emerald-600'
                    }`}
                  >
                    {isToggling ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : svc.isActive ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{svc.isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(svc)}
                    title="Permanently delete service"
                    aria-label={`Delete ${svc.title}`}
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

      {/* Add / Edit Service Modal */}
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
                {editingId ? 'Edit Service' : 'Add New Service'}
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
                  Service Image &amp; Live Preview (Uploads to Supabase catalog-images) *
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-5 relative h-36 rounded-lg overflow-hidden bg-navy-950 border border-metallic-300">
                    {previewUrl ? (
                      <SafeImage
                        src={previewUrl}
                        alt="Service preview"
                        fallbackTitle={title || 'Service Image Preview'}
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
                      id="service-image-upload"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="service-image-upload"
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
                    Service Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., 3D Modeling"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Card Icon
                  </label>
                  <select
                    value={iconName}
                    onChange={(e) => setIconName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm bg-white focus:outline-none focus:border-navy-800"
                  >
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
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
                  placeholder="Brief summary shown on the service card"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                  Full Service Overview
                </label>
                <textarea
                  rows={3}
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  placeholder="Detailed scope shown when clicking Learn More"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-metallic-300 text-sm focus:outline-none focus:border-navy-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Technical Capabilities (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={featuresText}
                    onChange={(e) => setFeaturesText(e.target.value)}
                    placeholder="Capability 1&#10;Capability 2"
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Deliverables (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={deliverablesText}
                    onChange={(e) => setDeliverablesText(e.target.value)}
                    placeholder="Deliverable 1&#10;Deliverable 2"
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    CAD Tools (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={toolsText}
                    onChange={(e) => setToolsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-metallic-300 text-xs focus:outline-none focus:border-navy-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase font-semibold text-navy-900 mb-1">
                    Turnaround Estimate
                  </label>
                  <input
                    type="text"
                    value={turnaroundEstimate}
                    onChange={(e) => setTurnaroundEstimate(e.target.value)}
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
                <span>Active — Show this service on the live public website</span>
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
                    <span>{editingId ? 'Save Changes' : 'Create Service'}</span>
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
              Delete Service?
            </h3>
            <p className="text-sm text-metallic-600">
              Are you sure you want to permanently delete{' '}
              <strong className="text-navy-950">{deleteTarget.title}</strong> from Supabase? This will remove it from the live public website immediately.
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
