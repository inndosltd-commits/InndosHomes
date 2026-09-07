import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from "lucide-react";
import type { CmsItem, CmsSection } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface CmsSectionEditorProps {
  section: CmsSection;
  index: number;
  total: number;
  onChange: (section: CmsSection) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart: (event: React.DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  isDragging?: boolean;
  isDropTarget?: boolean;
}

const fieldClass = "border-[#d7d2c7] bg-[#fbfaf6] focus-visible:ring-[#252525]";

export function CmsSectionEditor({
  section,
  index,
  total,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragEnd,
  isDragging = false,
  isDropTarget = false,
}: CmsSectionEditorProps) {
  const update = <K extends keyof CmsSection>(key: K, value: CmsSection[K]) => onChange({ ...section, [key]: value });
  const updateItem = (itemIndex: number, key: keyof CmsItem, value: string) => {
    const items = section.items.map((item, currentIndex) => currentIndex === itemIndex ? { ...item, [key]: value } : item);
    update("items", items);
  };
  const addItem = () => update("items", [...section.items, { title: "New point", body: "Describe this point." }]);

  return (
    <article
      className={`border bg-[#fbfaf6] transition-[box-shadow,opacity,border-color] ${section.visible ? "border-[#d7d2c7]" : "border-dashed border-[#aaa49a] opacity-70"} ${isDragging ? "opacity-45 shadow-none" : "shadow-sm"} ${isDropTarget ? "border-t-4 border-t-[#252525] shadow-[0_-8px_0_-4px_#252525]" : ""}`}
      data-testid={`editor-section-${section.id}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[#e4dfd5] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            draggable
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-md text-[#8d877d] transition-colors hover:bg-[#eeebe3] hover:text-[#252525] active:cursor-grabbing"
            aria-label={`Drag section ${index + 1} to reorder`}
            title="Drag to reorder"
            data-testid={`button-drag-section-${section.id}`}
          >
            <GripVertical className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8d877d]">Section {String(index + 1).padStart(2, "0")}</p>
            <p className="truncate text-sm font-bold text-[#252525]">{section.label || section.title || "Untitled section"}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" variant="ghost" size="icon" onClick={onMoveUp} disabled={index === 0} aria-label="Move section up" data-testid={`button-move-section-up-${section.id}`}>
            <ChevronUp className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={onMoveDown} disabled={index === total - 1} aria-label="Move section down" data-testid={`button-move-section-down-${section.id}`}>
            <ChevronDown className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => update("visible", !section.visible)} data-testid={`button-toggle-section-${section.id}`}>
            {section.visible ? "Visible" : "Hidden"}
          </Button>
          <Button type="button" variant="ghost" size="icon" className="text-[#8b3028] hover:bg-[#f4e4df]" onClick={onDelete} aria-label="Delete section" data-testid={`button-delete-section-${section.id}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="grid gap-5 p-5 md:grid-cols-2">
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">
          Section label
          <Input value={section.label} onChange={(event) => update("label", event.target.value)} className={fieldClass} data-testid={`input-section-label-${section.id}`} />
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">
          Layout
          <select value={section.type} onChange={(event) => update("type", event.target.value as CmsSection["type"])} className={`flex h-10 w-full rounded-md border px-3 py-2 text-sm font-normal normal-case tracking-normal outline-none ${fieldClass}`} data-testid={`select-section-type-${section.id}`}>
            <option value="hero">Hero</option>
            <option value="content">Content</option>
            <option value="feature">Feature grid</option>
            <option value="cta">Call to action</option>
          </select>
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850] md:col-span-2">
          Eyebrow
          <Input value={section.eyebrow} onChange={(event) => update("eyebrow", event.target.value)} className={fieldClass} data-testid={`input-section-eyebrow-${section.id}`} />
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850] md:col-span-2">
          Title
          <Input value={section.title} onChange={(event) => update("title", event.target.value)} className={`${fieldClass} text-base font-semibold`} data-testid={`input-section-title-${section.id}`} />
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850] md:col-span-2">
          Body copy
          <Textarea value={section.body} onChange={(event) => update("body", event.target.value)} className={`${fieldClass} min-h-24`} data-testid={`textarea-section-body-${section.id}`} />
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">
          Button text
          <Input value={section.buttonText} onChange={(event) => update("buttonText", event.target.value)} className={fieldClass} data-testid={`input-section-button-text-${section.id}`} />
        </label>
        <label className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">
          Button link
          <Input value={section.buttonHref} onChange={(event) => update("buttonHref", event.target.value)} className={fieldClass} data-testid={`input-section-button-href-${section.id}`} />
        </label>
        <div className="grid grid-cols-3 gap-3 md:col-span-2">
          {(["backgroundColor", "textColor", "accentColor"] as const).map((key) => (
            <label key={key} className="space-y-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">
              {key.replace("Color", "")}
              <div className="flex h-10 items-center gap-2 rounded-md border border-[#d7d2c7] bg-[#fbfaf6] px-2">
                <input type="color" value={section[key]} onChange={(event) => update(key, event.target.value)} className="h-7 w-8 cursor-pointer border-0 bg-transparent p-0" data-testid={`input-section-${key}-${section.id}`} />
                <span className="font-mono text-[10px] font-normal normal-case tracking-normal text-[#777168]">{section[key]}</span>
              </div>
            </label>
          ))}
        </div>
        <div className="space-y-3 border-t border-[#e4dfd5] pt-4 md:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#5d5850]">Items</p>
            <Button type="button" variant="outline" size="sm" onClick={addItem} data-testid={`button-add-item-${section.id}`}><Plus className="h-3.5 w-3.5" /> Add item</Button>
          </div>
          {section.items.map((item, itemIndex) => (
            <div key={`${section.id}-item-${itemIndex}`} className="grid gap-2 border-l-2 border-[#d7d2c7] pl-3 md:grid-cols-[0.7fr_1.3fr_auto]">
              <Input value={item.title} onChange={(event) => updateItem(itemIndex, "title", event.target.value)} placeholder="Item title" className={fieldClass} data-testid={`input-item-title-${section.id}-${itemIndex}`} />
              <Input value={item.body} onChange={(event) => updateItem(itemIndex, "body", event.target.value)} placeholder="Item body" className={fieldClass} data-testid={`input-item-body-${section.id}-${itemIndex}`} />
              <Button type="button" variant="ghost" size="icon" onClick={() => update("items", section.items.filter((_, currentIndex) => currentIndex !== itemIndex))} aria-label="Delete item" data-testid={`button-delete-item-${section.id}-${itemIndex}`}><Trash2 className="h-4 w-4 text-[#8b3028]" /></Button>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}