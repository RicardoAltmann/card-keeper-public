import { useEffect, useMemo, useState } from "react";
import { ChevronRight, FolderPlus, Folder, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  useCollections, useCreateCollection, useUpdateCollection, useDeleteCollection,
  useCollectionAggregates, type Collection,
} from "@/lib/queries";
import { useAppState } from "./AppState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator,
  ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const COLLAPSED_KEY = "spellbook:collections-sidebar:collapsed";

const MTG_COLORS = [
  { id: "W", label: "White", cls: "bg-mtg-w" },
  { id: "U", label: "Blue", cls: "bg-mtg-u" },
  { id: "B", label: "Black", cls: "bg-mtg-b" },
  { id: "R", label: "Red", cls: "bg-mtg-r" },
  { id: "G", label: "Green", cls: "bg-mtg-g" },
  { id: "C", label: "Colorless", cls: "bg-mtg-c" },
];

interface TreeNode { c: Collection; children: TreeNode[]; }

function buildTree(items: Collection[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  items.forEach((c) => byId.set(c.id, { c, children: [] }));
  const roots: TreeNode[] = [];
  byId.forEach((n) => {
    if (n.c.parent_id && byId.has(n.c.parent_id)) byId.get(n.c.parent_id)!.children.push(n);
    else roots.push(n);
  });
  return roots;
}

export function CollectionsSidebar() {
  const { data: collections = [] } = useCollections();
  const { data: aggregates = {} } = useCollectionAggregates();
  const { selectedCollectionId, setSelectedCollectionId } = useAppState();
  const tree = useMemo(() => buildTree(collections), [collections]);
  const [newDialog, setNewDialog] = useState<{ parentId: string | null } | null>(null);
  const [renameDialog, setRenameDialog] = useState<Collection | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    }
  }, [collapsed]);

  // Auto-select first collection if none selected
  useMemo(() => {
    if (!selectedCollectionId && collections.length > 0) {
      setSelectedCollectionId(collections[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collections.length, selectedCollectionId]);

  if (collapsed) {
    const selected = collections.find((c) => c.id === selectedCollectionId);
    return (
      <aside className="flex h-full w-10 flex-col items-center border-r bg-sidebar py-2 text-sidebar-foreground">
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => setCollapsed(false)}
          title={selected ? `Collections · ${selected.name}` : "Expand collections"}
        >
          <PanelLeftOpen className="h-4 w-4" />
        </Button>
        <div className="mt-2 [writing-mode:vertical-rl] rotate-180 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {selected?.name ?? "Collections"}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-60 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between px-3 py-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Collections</div>
        <div className="flex items-center gap-0.5">
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setNewDialog({ parentId: null })} title="New collection">
            <FolderPlus className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setCollapsed(true)} title="Collapse sidebar">
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {tree.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-muted-foreground">
            No collections yet
          </div>
        ) : (
          <ul className="space-y-0.5">
            {tree.map((n) => (
              <TreeRow
                key={n.c.id}
                node={n}
                depth={0}
                selectedId={selectedCollectionId}
                aggregates={aggregates}
                onSelect={setSelectedCollectionId}
                onNewChild={(pid) => setNewDialog({ parentId: pid })}
                onRename={setRenameDialog}
              />
            ))}
          </ul>
        )}
      </div>

      <NewCollectionDialog
        open={!!newDialog}
        parentId={newDialog?.parentId ?? null}
        onClose={() => setNewDialog(null)}
      />
      <RenameDialog collection={renameDialog} onClose={() => setRenameDialog(null)} />
    </aside>
  );

}

function TreeRow({
  node, depth, selectedId, aggregates, onSelect, onNewChild, onRename,
}: {
  node: TreeNode; depth: number; selectedId: string | null;
  aggregates: Record<string, { card_count: number; market_value_usd: number }>;
  onSelect: (id: string) => void;
  onNewChild: (parentId: string) => void;
  onRename: (c: Collection) => void;
}) {
  const [open, setOpen] = useState(true);
  const updateMut = useUpdateCollection();
  const deleteMut = useDeleteCollection();
  const hasChildren = node.children.length > 0;
  const selected = selectedId === node.c.id;
  const colorCls = MTG_COLORS.find((c) => c.id === node.c.color)?.cls;
  const agg = aggregates[node.c.id];

  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            onClick={() => onSelect(node.c.id)}
            className={cn(
              "group flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-sm transition-colors",
              selected ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
            )}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
          >
            {hasChildren ? (
              <span
                role="button"
                onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                className="flex h-4 w-4 items-center justify-center"
              >
                <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")} />
              </span>
            ) : (
              <span className="h-4 w-4" />
            )}
            {colorCls ? (
              <span className={cn("h-2.5 w-2.5 rounded-full border border-border/40", colorCls)} />
            ) : (
              <Folder className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate">{node.c.name}</span>
            {agg && agg.card_count > 0 && (
              <span className="shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                <div>{agg.card_count}</div>
                {agg.market_value_usd > 0 && <div>${agg.market_value_usd.toFixed(0)}</div>}
              </span>
            )}
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          <ContextMenuItem onClick={() => onRename(node.c)}>Rename</ContextMenuItem>
          <ContextMenuItem onClick={() => onNewChild(node.c.id)}>New sub-collection</ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger>Accent color</ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuItem onClick={() => updateMut.mutate({ id: node.c.id, color: null })}>None</ContextMenuItem>
              {MTG_COLORS.map((c) => (
                <ContextMenuItem key={c.id} onClick={() => updateMut.mutate({ id: node.c.id, color: c.id })}>
                  <span className={cn("mr-2 h-3 w-3 rounded-full border border-border/40", c.cls)} />
                  {c.label}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => {
              if (confirm(`Delete "${node.c.name}" and all its cards?`)) {
                deleteMut.mutate(node.c.id, { onSuccess: () => toast.success("Collection deleted") });
              }
            }}
          >
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {hasChildren && open && (
        <ul className="space-y-0.5">
          {node.children.map((child) => (
            <TreeRow key={child.c.id} node={child} depth={depth + 1}
              selectedId={selectedId} aggregates={aggregates} onSelect={onSelect}
              onNewChild={onNewChild} onRename={onRename} />
          ))}
        </ul>
      )}
    </li>
  );
}

function NewCollectionDialog({ open, parentId, onClose }: { open: boolean; parentId: string | null; onClose: () => void }) {
  const [name, setName] = useState("");
  const create = useCreateCollection();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    create.mutate({ name: name.trim(), parent_id: parentId }, {
      onSuccess: () => { setName(""); onClose(); toast.success("Collection created"); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setName(""); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{parentId ? "New sub-collection" : "New collection"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input autoFocus placeholder="Modern deck, Trade pile, Cube…" value={name} onChange={(e) => setName(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ collection, onClose }: { collection: Collection | null; onClose: () => void }) {
  const [name, setName] = useState(collection?.name ?? "");
  const update = useUpdateCollection();
  useMemo(() => { if (collection) setName(collection.name); }, [collection]);

  if (!collection) return null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    update.mutate({ id: collection.id, name: name.trim() }, {
      onSuccess: () => { onClose(); toast.success("Renamed"); },
    });
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Rename collection</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
