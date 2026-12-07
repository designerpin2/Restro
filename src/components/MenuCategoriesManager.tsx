import { useMemo, useState } from 'react';
import { Check, FolderPlus, Pencil, Trash2, X } from 'lucide-react';
import type { MenuItem } from '../types/order';

interface MenuCategoriesManagerProps {
  menu: MenuItem[];
  customCategories?: string[];
  selectedCategoryFilter?: string;
  onSelectCategoryFilter?: (category: string) => void;
  onAddCategory: (name: string) => Promise<unknown>;
  onRenameCategory: (oldName: string, newName: string) => Promise<unknown>;
  onDeleteCategory: (name: string) => Promise<unknown>;
  tone?: 'light' | 'dark';
}

function extractReadableError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as {
        error?: string;
        path?: string | null;
        authInfo?: { email?: string | null; emailVerified?: boolean | null };
      };
      if (parsed?.error) {
        const lower = parsed.error.toLowerCase();
        if (lower.includes('missing or insufficient permissions')) {
          const email = parsed.authInfo?.email;
          if (!email) {
            return 'Your admin session expired. Please log out and sign in again.';
          }
          return `Permission denied for ${email}${parsed.path ? ` on ${parsed.path}` : ''}. Confirm this email is assigned to this outlet, or log out and sign back in.`;
        }
        return parsed.error;
      }
    } catch {
      // Plain error message
    }
    return err.message || fallback;
  }
  return fallback;
}

export function MenuCategoriesManager({
  menu,
  customCategories = [],
  selectedCategoryFilter = 'All',
  onSelectCategoryFilter,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  tone = 'light',
}: MenuCategoriesManagerProps) {
  const isDark = tone === 'dark';

  const [newCategory, setNewCategory] = useState('');
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categoryRows = useMemo(() => {
    const counts = new Map<string, number>();
    const canonical = new Map<string, string>();

    for (const cat of customCategories) {
      const trimmed = cat.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!canonical.has(key)) {
        canonical.set(key, trimmed);
        counts.set(key, 0);
      }
    }

    for (const item of menu) {
      const trimmed = (item.category || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!canonical.has(key)) {
        canonical.set(key, trimmed);
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return Array.from(canonical.entries()).map(([key, label]) => ({
      key,
      label,
      count: counts.get(key) ?? 0,
    }));
  }, [menu, customCategories]);

  const showTransientNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCategory.trim();
    if (!cleaned) return;
    setBusyKey('__add__');
    setError(null);
    setNotice(null);
    try {
      await onAddCategory(cleaned);
      setNewCategory('');
      showTransientNotice(`Category "${cleaned}" added.`);
    } catch (err) {
      setError(extractReadableError(err, 'Could not add category.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRenameSubmit = async (oldName: string) => {
    const next = editDraft.trim();
    if (!next || next.toLowerCase() === oldName.toLowerCase()) {
      setEditingName(null);
      setEditDraft('');
      return;
    }
    setBusyKey(`rename:${oldName}`);
    setError(null);
    setNotice(null);
    try {
      await onRenameCategory(oldName, next);
      if (selectedCategoryFilter.toLowerCase() === oldName.toLowerCase()) {
        onSelectCategoryFilter?.(next);
      }
      setEditingName(null);
      setEditDraft('');
      showTransientNotice(`Renamed "${oldName}" to "${next}".`);
    } catch (err) {
      setError(extractReadableError(err, 'Could not rename category.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (name: string, count: number) => {
    setBusyKey(`delete:${name}`);
    setError(null);
    setNotice(null);
    try {
      await onDeleteCategory(name);
      if (selectedCategoryFilter.toLowerCase() === name.toLowerCase()) {
        onSelectCategoryFilter?.('All');
      }
      if (editingName === name) {
        setEditingName(null);
        setEditDraft('');
      }
      showTransientNotice(
        count > 0
          ? `Removed "${name}" and moved its ${count} dish${count === 1 ? '' : 'es'} safely.`
          : `Removed category "${name}".`
      );
    } catch (err) {
      setError(extractReadableError(err, 'Could not remove category.'));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section
      aria-label="Manage menu categories"
      className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
        isDark ? 'bg-[#1B1D1B] border-[#2D302D]' : 'bg-white border-[#E5E5E0]'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3
            className={`font-display text-base sm:text-lg font-semibold ${
              isDark ? 'text-white' : 'text-[#141413]'
            }`}
          >
            Manage Menu Categories ({categoryRows.length})
          </h3>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-[#9B9F99]' : 'text-[#6B6B65]'}`}>
            Add, rename, or remove categories. New categories appear instantly in the Dish form dropdown.
          </p>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            maxLength={48}
            placeholder="New category (e.g. Combos)"
            aria-label="New menu category name"
            className={`flex-1 sm:w-56 min-h-[42px] px-3 rounded-xl border text-xs ${
              isDark
                ? 'bg-[#121312] border-[#2D302D] text-white placeholder:text-[#6B6F6A] focus:border-[#86EFAC]'
                : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#141413] placeholder:text-[#8E8E87] focus:border-[#166534]'
            } focus:outline-none`}
          />
          <button
            type="submit"
            disabled={busyKey === '__add__' || !newCategory.trim()}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            {busyKey === '__add__' ? 'Adding...' : 'Add Category'}
          </button>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className={`p-2.5 rounded-xl border text-xs font-medium ${
            isDark
              ? 'bg-[#450A0A]/40 border-[#7F1D1D] text-[#FCA5A5]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {error}
        </div>
      )}

      {notice && (
        <p className={`text-xs font-medium ${isDark ? 'text-[#86EFAC]' : 'text-[#166534]'}`}>
          {notice}
        </p>
      )}

      {categoryRows.length === 0 ? (
        <p className={`text-xs py-2 ${isDark ? 'text-[#838781]' : 'text-[#6B6B65]'}`}>
          No categories yet. Add your first category above to organize your menu.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {onSelectCategoryFilter && (
            <button
              type="button"
              onClick={() => onSelectCategoryFilter('All')}
              className={`min-h-[40px] px-3 rounded-xl border text-left flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                selectedCategoryFilter === 'All'
                  ? isDark
                    ? 'bg-[#F3F3EF] border-[#F3F3EF] text-[#121312]'
                    : 'bg-[#141413] border-[#141413] text-white'
                  : isDark
                    ? 'bg-[#121312] border-[#2D302D] text-[#D4D6D2] hover:border-[#454A45]'
                    : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#141413] hover:border-[#C5C5BD]'
              }`}
            >
              <span>All Dishes</span>
              <span className="font-mono tabular-nums opacity-75">{menu.length}</span>
            </button>
          )}

          {categoryRows.map((cat) => {
            const isEditing = editingName === cat.label;
            const isActiveFilter =
              onSelectCategoryFilter &&
              selectedCategoryFilter.toLowerCase() === cat.label.toLowerCase();
            const isBusy =
              busyKey === `rename:${cat.label}` || busyKey === `delete:${cat.label}`;

            return (
              <div
                key={cat.key}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors ${
                  isActiveFilter
                    ? isDark
                      ? 'bg-[#166534]/20 border-[#166534] text-white'
                      : 'bg-[#166534]/8 border-[#166534] text-[#141413]'
                    : isDark
                      ? 'bg-[#121312] border-[#2D302D] text-[#E5E7E3]'
                      : 'bg-[#FAF9F7] border-[#E5E5E0] text-[#141413]'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleRenameSubmit(cat.label);
                        } else if (e.key === 'Escape') {
                          setEditingName(null);
                          setEditDraft('');
                        }
                      }}
                      autoFocus
                      maxLength={48}
                      aria-label={`Rename ${cat.label}`}
                      className={`flex-1 min-w-0 min-h-[32px] px-2 rounded-lg border text-xs ${
                        isDark
                          ? 'bg-[#1B1D1B] border-[#3A3F3A] text-white'
                          : 'bg-white border-[#C5C5BD] text-[#141413]'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRenameSubmit(cat.label)}
                      aria-label="Save category name"
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-[#166534] text-white flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingName(null);
                        setEditDraft('');
                      }}
                      aria-label="Cancel rename"
                      className={`min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center cursor-pointer ${
                        isDark ? 'text-[#9B9F99] hover:text-white' : 'text-[#6B6B65] hover:text-[#141413]'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectCategoryFilter?.(cat.label)}
                      disabled={!onSelectCategoryFilter}
                      className={`flex-1 min-w-0 text-left flex items-center gap-2 truncate ${
                        onSelectCategoryFilter ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span className="font-semibold truncate">{cat.label}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] shrink-0 ${
                          isDark ? 'text-[#9B9F99]' : 'text-[#6B6B65]'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingName(cat.label);
                          setEditDraft(cat.label);
                        }}
                        aria-label={`Rename ${cat.label}`}
                        className={`min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          isDark
                            ? 'text-[#9B9F99] hover:text-white hover:bg-[#272B27]'
                            : 'text-[#6B6B65] hover:text-[#141413] hover:bg-white'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(cat.label, cat.count)}
                        aria-label={`Remove ${cat.label}`}
                        className={`min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          isDark
                            ? 'text-[#9B9F99] hover:text-[#FCA5A5] hover:bg-[#450A0A]/40'
                            : 'text-[#8E8E87] hover:text-[#B91C1C] hover:bg-[#FEF2F2]'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
