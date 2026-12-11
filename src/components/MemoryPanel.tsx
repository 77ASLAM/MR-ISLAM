import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { MemoryCategory, MemoryItem } from '../types/assistant';
import { CATEGORY_LABELS } from '../utils/storage';

interface MemoryPanelProps {
  mode: 'memory' | 'notes_goals';
  items: MemoryItem[];
  onAdd: (category: MemoryCategory, title: string, content: string) => void;
  onUpdate: (id: string, updates: Partial<Pick<MemoryItem, 'category' | 'title' | 'content' | 'completed'>>) => void;
  onDelete: (id: string) => void;
}

export const MemoryPanel: React.FC<MemoryPanelProps> = ({
  mode,
  items,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const allowedCategories: MemoryCategory[] =
    mode === 'memory' ? ['memory', 'preference'] : ['goal', 'note'];

  const [filter, setFilter] = useState<'all' | MemoryCategory>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCategory, setNewCategory] = useState<MemoryCategory>(allowedCategories[0]);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>(allowedCategories[0]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => allowedCategories.includes(item.category))
      .filter((item) => (filter === 'all' ? true : item.category === filter))
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.content.toLowerCase().includes(q)
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [items, allowedCategories, filter, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onAdd(newCategory, newTitle.trim(), newContent.trim());
    setNewTitle('');
    setNewContent('');
    setShowAddForm(false);
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditContent(item.content);
    setEditCategory(item.category);
  };

  const saveEdit = (id: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    onUpdate(id, {
      title: editTitle.trim(),
      content: editContent.trim(),
      category: editCategory,
    });
    setEditingId(null);
  };

  return (
    <div className="flex flex-col h-full min-h-0 p-4 space-y-4 overflow-y-auto">
      {/* Header & Add Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            {mode === 'memory' ? 'الذاكرة الشخصية والتفضيلات' : 'الملاحظات والأهداف'}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === 'memory'
              ? 'معلومات سمحت لمستر إسلام بتذكرها لتخصيص تجربتك'
              : 'دوّن ملاحظاتك وتابع إنجاز أهدافك الشخصية'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewCategory(allowedCategories[0]);
            setShowAddForm((v) => !v);
          }}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-gradient-to-l from-blue-600 to-purple-600 text-white text-xs font-medium cursor-pointer hover:brightness-110 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{mode === 'memory' ? 'إضافة معلومة' : 'إضافة ملاحظة أو هدف'}</span>
        </button>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-[#0C1329] border border-blue-500/35 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-300">إضافة عنصر جديد</span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {allowedCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNewCategory(cat)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  newCategory === cat
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#070B16] text-slate-300 border border-slate-800'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="العنوان المختصر..."
            required
            className="w-full min-h-[44px] rounded-xl bg-[#05070E] border border-slate-800 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />

          <textarea
            rows={3}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="التفاصيل التي تود حفظها..."
            required
            className="w-full rounded-xl bg-[#05070E] border border-slate-800 p-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              حفظ الآن
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[42px] px-4 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في المحفوظات..."
            className="w-full min-h-[44px] rounded-xl bg-[#0B1124] border border-slate-800 pr-10 pl-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0B1124] border border-slate-800 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'all' ? 'bg-blue-600/25 text-sky-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            الكل
          </button>
          {allowedCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === cat ? 'bg-purple-600/25 text-purple-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 rounded-2xl border border-dashed border-slate-800 text-slate-400 space-y-2">
          <p className="text-sm font-medium text-slate-300">لا توجد عناصر محفوظة هنا بعد</p>
          <p className="text-xs max-w-sm leading-relaxed">
            أضف معلوماتك يدوياً من الزر أعلاه، أو شاركها مع مستر إسلام أثناء المحادثة ووافق على حفظها.
          </p>
        </div>
      ) : (
        <div className="space-y-3 pb-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-[#0B1124] border border-slate-800/90 p-4 space-y-2.5"
            >
              {editingId === item.id ? (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    {allowedCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditCategory(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
                          editCategory === cat
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#05070E] text-slate-300 border border-slate-800'
                        }`}
                      >
                        {CATEGORY_LABELS[cat]}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#05070E] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <textarea
                    rows={3}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-xl bg-[#05070E] border border-slate-700 p-3 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => saveEdit(item.id)}
                      className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-medium cursor-pointer"
                    >
                      حفظ التعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[40px] px-4 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {item.category === 'goal' && (
                        <button
                          type="button"
                          onClick={() => onUpdate(item.id, { completed: !item.completed })}
                          aria-label={item.completed ? 'تحديد كنشط' : 'تحديد كمكتمل'}
                          className="mt-0.5 text-sky-400 hover:text-sky-300 cursor-pointer shrink-0"
                        >
                          {item.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-sky-400" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-500" />
                          )}
                        </button>
                      )}
                      <div className="min-w-0">
                        <h3
                          className={`text-sm font-bold ${
                            item.completed ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {item.title}
                        </h3>
                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                          <span>{CATEGORY_LABELS[item.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(item.updatedAt).toLocaleDateString('ar-EG')}
                          </span>
                          {item.category === 'goal' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.completed ? 'مكتمل' : 'قيد التنفيذ'}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label="تعديل"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-sky-300 hover:bg-sky-500/10 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label="حذف"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {item.content}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
