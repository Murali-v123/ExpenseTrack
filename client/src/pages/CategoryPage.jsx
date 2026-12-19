import React, { useState, useEffect } from 'react';
import {
  Tag,
  Plus,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  X,
  Palette,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const EMOJI_OPTIONS = [
  '🍔','🛒','🚗','🛍️','💡','📚','🎬','💊','📺','💳',
  '💰','🏠','✈️','🎮','🏋️','🎵','👗','🐾','🌿','⚽',
  '📱','💻','🎁','🍕','☕','🍺','🏥','🚌','⛽','🧴',
  '🎓','💼','🏦','📊','🌐','🎯','🔧','🧹','🌟','❤️',
];

const COLOR_OPTIONS = [
  'var(--color-primary)','var(--color-success)','var(--color-savings)','var(--color-warning)','#ec4899',
  '#8b5cf6','var(--color-expense)','#06b6d4','#84cc16','#f97316',
  '#14b8a6','var(--color-text-subtle)','#eab308','#0ea5e9','#a855f7',
];

const DEFAULT_FORM = {
  name: '',
  type: 'expense',
  icon: '🏷️',
  color: 'var(--color-primary)',
};

const CategoryPage = () => {
  const { showSuccess, showError } = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeletingId, setIsDeletingId] = useState(null);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const params = filterType !== 'all' ? { type: filterType } : {};
      const { data } = await api.get('/categories', { params });
      setCategories(data.categories || []);
    } catch (err) {
      showError('Failed to load categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [filterType]);

  const openCreate = () => {
    setEditingCategory(null);
    setFormData(DEFAULT_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name,
      type: cat.type || 'expense',
      icon: cat.icon || '🏷️',
      color: cat.color || 'var(--color-primary)',
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
    setFormData(DEFAULT_FORM);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showError('Category name is required');
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (editingCategory && !editingCategory.isPredefined) {
        await api.put(`/categories/${editingCategory._id}`, formData);
        showSuccess('Category updated');
      } else {
        await api.post('/categories', formData);
        showSuccess('Category created');
      }
      closeModal();
      fetchCategories();
    } catch (err) {
      showError(err.response?.data?.message || err.message || 'Operation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = async (cat) => {
    try {
      setIsDeletingId(cat._id);
      await api.delete(`/categories/${cat._id}`);
      showSuccess('Category deleted');
      fetchCategories();
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.inUse) {
        setDeleteTarget({
          category: cat,
          usageCount: err.response.data.usageCount,
        });
      } else {
        showError(err.response?.data?.message || 'Failed to delete category');
      }
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleForceDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeletingId(deleteTarget.category._id);
      await api.delete(`/categories/${deleteTarget.category._id}?force=true`);
      showSuccess('Category deleted');
      setDeleteTarget(null);
      fetchCategories();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to delete category');
    } finally {
      setIsDeletingId(null);
    }
  };

  const customCategories = categories.filter(c => !c.isPredefined);
  const predefinedCategories = categories.filter(c => c.isPredefined);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Tag className="w-6 h-6 text-[var(--color-primary)]" />
            <span>Category Taxonomy</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Organize expenses and income with custom tags, colors and symbols
          </p>
        </div>

        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Category</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[var(--color-border-subtle)] pb-3">
        {[
          { id: 'all', label: 'All Categories' },
          { id: 'expense', label: 'Expenses' },
          { id: 'income', label: 'Income' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterType(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              filterType === tab.id
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-text)]'
                : 'text-[var(--color-text-muted)] hover:text-white bg-[var(--color-bg)] border border-[var(--color-border-subtle)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="p-12 flex justify-center text-[var(--color-text-muted)]">
          <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Custom Categories */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
                Custom Categories ({customCategories.length})
              </h2>
            </div>

            {customCategories.length === 0 ? (
              <div className="bg-[var(--color-surface)] border border-[var(--color-border-subtle)] rounded-xl p-8 text-center">
                <div className="w-10 h-10 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] flex items-center justify-center mx-auto mb-3">
                  <Tag className="w-5 h-5 text-[var(--color-primary)]" />
                </div>
                <p className="text-[var(--color-text)] font-medium text-xs sm:text-sm">No custom categories yet</p>
                <p className="text-[var(--color-text-muted)] text-xs mt-1">Create categories with custom icons and colors</p>
                <button
                  onClick={openCreate}
                  className="mt-3 text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Create your first category →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customCategories.map((cat) => (
                  <div
                    key={cat._id}
                    className="bg-[var(--color-surface)] border border-[var(--color-border-subtle)] rounded-xl p-3.5 flex items-center gap-3 hover:border-[var(--color-border)] transition-colors"
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-lg flex-shrink-0"
                      style={{ backgroundColor: `${cat.color}15`, border: `1px solid ${cat.color}35` }}
                    >
                      {cat.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-medium text-xs sm:text-sm truncate">{cat.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.2 rounded"
                          style={{ backgroundColor: `${cat.color}15`, color: cat.color }}
                        >
                          {cat.type}
                        </span>
                        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => openEdit(cat)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)] transition-colors"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteClick(cat)}
                        disabled={isDeletingId === cat._id}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-expense)] hover:bg-[var(--color-expense)]/10 transition-colors disabled:opacity-50"
                        title="Delete"
                      >
                        {isDeletingId === cat._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Predefined Categories */}
          {(filterType === 'all' || filterType === 'expense' || filterType === 'income') && predefinedCategories.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider mb-2.5">
                Standard Built-in Categories
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {predefinedCategories.map((cat) => (
                  <div
                    key={cat._id || cat.name}
                    className="bg-[var(--color-bg)] border border-[var(--color-border-subtle)] rounded-lg p-2.5 flex items-center gap-2 opacity-80"
                  >
                    <div
                      className="w-7 h-7 rounded flex items-center justify-center text-sm flex-shrink-0"
                      style={{ backgroundColor: `${cat.color || 'var(--color-primary)'}15` }}
                    >
                      {cat.icon || '🏷️'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[var(--color-text)] text-xs font-medium truncate">{cat.name}</p>
                      <p className="text-[var(--color-text-muted)] text-[10px] capitalize">{cat.type}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[var(--color-text-subtle)] mt-2">Standard categories cannot be altered or removed.</p>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border-muted)] rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg)]">
              <h2 className="text-sm font-semibold text-white">
                {editingCategory ? 'Edit Category' : 'New Category'}
              </h2>
              <button onClick={closeModal} className="p-1 text-[var(--color-text-muted)] hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Pet Care, Gaming"
                  className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[var(--color-primary)]"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1">
                  Type
                </label>
                <div className="flex gap-2">
                  {['expense', 'income'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, type: t }))}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors border cursor-pointer ${
                        formData.type === t
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-text)] border-[var(--color-primary)]'
                          : 'bg-[var(--color-bg)] text-[var(--color-text-muted)] border-[var(--color-border-subtle)] hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1">
                  Icon
                </label>
                <div className="flex items-center gap-2.5 mb-2">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: `${formData.color}20`, border: `1px solid ${formData.color}40` }}
                  >
                    {formData.icon}
                  </div>
                  <input
                    type="text"
                    value={formData.icon}
                    onChange={e => setFormData(p => ({ ...p, icon: e.target.value }))}
                    placeholder="Emoji or text"
                    className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-[var(--color-primary)]"
                    maxLength={4}
                  />
                </div>
                <div className="grid grid-cols-10 gap-1">
                  {EMOJI_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, icon: emoji }))}
                      className={`w-7 h-7 rounded flex items-center justify-center text-sm transition-colors hover:bg-[var(--color-surface-2)] cursor-pointer ${
                        formData.icon === emoji ? 'bg-[var(--color-primary)]/30 ring-1 ring-[var(--color-primary)]' : ''
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1">
                  Color Tag
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, color }))}
                      className={`w-6 h-6 rounded-full transition-transform hover:scale-110 cursor-pointer ${
                        formData.color === color ? 'ring-2 ring-white scale-110' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <div className="flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                    <input
                      type="color"
                      value={formData.color}
                      onChange={e => setFormData(p => ({ ...p, color: e.target.value }))}
                      className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0"
                      title="Custom color"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 py-2 rounded-lg bg-[var(--color-surface-2)] text-[var(--color-text-muted)] text-xs font-semibold hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] text-xs font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingCategory ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Force Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="bg-[var(--color-surface)] border border-[var(--color-expense)]/30 rounded-xl w-full max-w-sm p-5 shadow-2xl">
            <div className="w-10 h-10 rounded-lg bg-[var(--color-danger-bg)] flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-5 h-5 text-[var(--color-expense)]" />
            </div>
            <h3 className="text-white font-semibold text-center text-sm mb-1.5">Category In Use</h3>
            <p className="text-[var(--color-text-muted)] text-xs text-center mb-5">
              <span className="text-white font-medium">"{deleteTarget.category.name}"</span> is used in{' '}
              <span className="text-[var(--color-expense)] font-semibold">{deleteTarget.usageCount} transaction{deleteTarget.usageCount !== 1 ? 's' : ''}</span>.
              Deleting it keeps the title on those records but unlinks the category mapping.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2 rounded-lg bg-[var(--color-surface-2)] text-[var(--color-text-muted)] text-xs font-semibold hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleForceDelete}
                disabled={isDeletingId === deleteTarget?.category._id}
                className="flex-1 py-2 rounded-lg bg-[var(--color-expense)] hover:bg-[var(--color-expense-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {isDeletingId === deleteTarget?.category._id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryPage;
