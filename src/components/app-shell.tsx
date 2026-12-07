import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import {
  Bird, ArrowUpRight, ClipboardPlus, Search, PanelLeftClose, PanelLeftOpen, LayoutDashboard, Warehouse, Boxes, Egg, Wheat,
  Stethoscope, Wallet, Settings, LogOut, Menu, Thermometer, Bell, Table, ChartNoAxesCombined
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { smartEntryEnabled } from "@/lib/smart-entry";

const nav = [
  { to: "/dashboard",  label: "Dashboard",      icon: LayoutDashboard },
  ...(smartEntryEnabled ? [{ to: "/smart-entry", label: "Smart Entry", icon: ClipboardPlus } as const] : []),
  { to: "/register",   label: "Operations Register", icon: Table },
  { to: "/climate",    label: "Climate",         icon: Thermometer },
  { to: "/farms",      label: "Farms",           icon: Warehouse },
  { to: "/batches",    label: "Bird Batches",    icon: Boxes },
  { to: "/eggs",       label: "Egg Production",  icon: Egg },
  { to: "/feed",       label: "Feed",            icon: Wheat },
  { to: "/health",     label: "Health",          icon: Stethoscope },
  { to: "/alerts",     label: "Alerts",          icon: Bell },
  { to: "/predictions", label: "Predictions",     icon: ChartNoAxesCombined },
  { to: "/finance",    label: "Finance",         icon: Wallet },
  { to: "/settings",   label: "Settings",        icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, roles, signOut } = useAuth();
  const nav2 = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const results = nav.filter(item => item.label.toLowerCase().includes(term.trim().toLowerCase()));
  function closeSearch(value: boolean) {
    setSearch(value);
    if (!value) setTerm("");
  }
  useEffect(() => {
    const searchShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setSearch(true);
    };
    window.addEventListener("keydown", searchShortcut);
    return () => window.removeEventListener("keydown", searchShortcut);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    nav2({ to: "/auth", replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside id="desktop-sidebar" className={cn("sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex md:flex-col", collapsed && "md:hidden")}>
        <SidebarInner path={path} onNav={() => {}} email={user?.email} roles={roles} onSignOut={handleSignOut} />
      </aside>


      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-3 border-b border-border bg-background/80 px-4 pb-3 backdrop-blur md:px-8">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label="Open navigation"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[min(18rem,90vw)] border-sidebar-border bg-sidebar p-0 text-sidebar-foreground md:hidden" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarInner path={path} onNav={() => setOpen(false)} email={user?.email} roles={roles} onSignOut={handleSignOut} />
            </SheetContent>
          </Sheet>
          <span className="font-semibold md:hidden">POULTRA</span>
          <Button variant="ghost" size="icon" className="hidden md:inline-flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="desktop-sidebar" aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </Button>
          <div className="flex-1" />
          <Button variant="ghost" size="icon" aria-label="Search pages" onClick={() => setSearch(true)}><Search className="size-4" /></Button>
          {smartEntryEnabled && <Button asChild size="sm"><Link to="/smart-entry" aria-label="Smart Entry"><ClipboardPlus className="size-4" /><span className="hidden sm:inline">Smart Entry</span></Link></Button>}
          <Button asChild variant="ghost" size="icon"><Link to="/alerts" aria-label="Open alerts"><Bell className="size-4" /></Link></Button>
          <div className="hidden text-sm text-muted-foreground sm:block">{user?.email}</div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
      <Dialog open={search} onOpenChange={closeSearch}>
        <DialogContent className="max-h-[80dvh] overflow-auto">
          <DialogTitle>Find a page</DialogTitle>
          <DialogDescription>Search the POULTRA workspace.</DialogDescription>
          <Input value={term} onChange={event => setTerm(event.target.value)} placeholder="Search pages" aria-label="Search pages" />
          {results.length ? <nav className="grid gap-1" aria-label="Page search results">
            {results.map(item => <Link key={item.to} to={item.to} onClick={() => closeSearch(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-muted">
              <item.icon className="size-4 text-primary" />{item.label}<ArrowUpRight className="ml-auto size-4 text-muted-foreground" />
            </Link>)}
          </nav> : <p className="text-sm text-muted-foreground">No matching pages.</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SidebarInner({ path, onNav, email, roles, onSignOut }: { path: string; onNav: () => void; email?: string; roles: string[]; onSignOut: () => void; }) {
  return (
    <div className="flex h-full min-h-0 flex-col pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-between p-5">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-primary text-primary-foreground shadow-elegant"><Bird className="h-5 w-5" /></div>
          <span className="font-display text-lg font-semibold">POULTRA</span>
        </div>
      </div>
      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {nav.map((item) => {
          const active = path === item.to || path.startsWith(item.to + "/");
          return (
            <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined} onClick={onNav} className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}>
              <item.icon className="h-4 w-4" /> {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg bg-sidebar-accent/40 p-3 text-xs">
          <div className="truncate font-medium text-sidebar-accent-foreground">{email}</div>
          <div className="mt-0.5 text-sidebar-foreground/70">{roles.join(", ") || "no role"}</div>
        </div>
        <Button variant="ghost" className="mt-2 w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" onClick={onSignOut}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
