import React, { useMemo, useState } from 'react';

export const STANDARD_MENU_CATEGORIES: string[] = [
  'Omelette',
  'Boiled Eggs',
  'Half Fry',
  'Egg Bhurji',
  'Egg Rice & Roll',
  'Egg Curry',
  'Kulcha & Breads',
  'Starters & Snacks',
  'Main Course',
  'Rolls & Burgers',
  'Rice & Biryani',
  'Noodles & Chinese',
  'Tandoor & Kebab',
  'Beverages & Chai',
  'Desserts',
  'Combos',
  'Specials',
];

const ADD_NEW_SENTINEL = '__ADD_NEW_CATEGORY__';

interface CategorySelectFieldProps {
  value: string;
  onChange: (nextCategory: string) => void;
  existingCategories?: string[];
  tone?: 'light' | 'dark';
  label?: string;
}

export const CategorySelectField: React.FC<CategorySelectFieldProps> = ({
  value,
  onChange,
  existingCategories = [],
  tone = 'light',
  label = 'Category',
}) => {
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  const options = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addUnique = (cat: string) => {
      const cleaned = cat.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(cleaned);
      }
    };
    existingCategories.forEach(addUnique);
    STANDARD_MENU_CATEGORIES.forEach(addUnique);
    if (value.trim()) addUnique(value);
    return list;
  }, [existingCategories, value]);

  const isDark = tone === 'dark';

  const selectClass = isDark
    ? 'w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500'
    : 'w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-600';

  const inputClass = isDark
    ? 'mt-2 w-full rounded-xl border border-amber-500/60 bg-stone-950 px-3 py-2 text-sm text-white placeholder-stone-500 outline-none focus:border-amber-400'
    : 'mt-2 w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-emerald-600';

  return (
    <div>
      <label
        className={`mb-1 block text-xs font-medium ${
          isDark ? 'text-stone-400' : 'text-stone-600'
        }`}
      >
        {label}
      </label>
      <select
        value={isAddingCustom ? ADD_NEW_SENTINEL : value || options[0] || 'Specials'}
        onChange={(e) => {
          const next = e.target.value;
          if (next === ADD_NEW_SENTINEL) {
            setIsAddingCustom(true);
            onChange('');
          } else {
            setIsAddingCustom(false);
            onChange(next);
          }
        }}
        className={selectClass}
      >
        {options.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
        <option value={ADD_NEW_SENTINEL}>+ Add New Category...</option>
      </select>

      {isAddingCustom && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type new category (e.g. Paratha, Momos)"
            maxLength={48}
            autoFocus
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => {
              setIsAddingCustom(false);
              if (!value.trim()) {
                onChange(options[0] || 'Specials');
              }
            }}
            className={`mt-2 shrink-0 rounded-lg px-2.5 py-2 text-xs font-semibold ${
              isDark
                ? 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
};
