import { useEffect, useState } from "react";
import {
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { challenges } from "./challenges";
import type { TeamMode } from "./teamTypes";
export function CommandPalette({
  modules,
  kidLabels,
  onModule,
  onView,
  onChallenge,
  onFeed,
  onReset,
}: {
  modules: { id: string; name: string }[];
  kidLabels: boolean;
  onModule: (id: string) => void;
  onView: (mode: TeamMode) => void;
  onChallenge: (id: string) => void;
  onFeed: () => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const run = (action: () => void) => {
    action();
    setOpen(false);
  };
  return (
    <>
      <Button variant="outline" className="min-h-11" onClick={() => setOpen(true)}>
        Find an action <kbd className="ml-2 text-xs">Ctrl/⌘ K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0 [&>button:last-child]:min-h-11 [&>button:last-child]:min-w-11">
          <DialogTitle className="sr-only">Code City actions</DialogTitle>
          <DialogDescription className="sr-only">
            Find a project part, choose a view, or start a shared challenge.
          </DialogDescription>
          <Command>
            <CommandInput
              placeholder={kidLabels ? "Where do you want to go?" : "Search modules and actions…"}
            />
            <CommandList>
              <CommandEmpty>No matching actions.</CommandEmpty>
              <CommandGroup heading="Views">
                {(["city", "galaxy", "split"] as const).map((view) => (
                  <CommandItem
                    key={view}
                    className="min-h-11"
                    onSelect={() => run(() => onView(view))}
                  >
                    {view === "split" ? "Both worlds" : view}
                  </CommandItem>
                ))}
                <CommandItem className="min-h-11" onSelect={() => run(onFeed)}>
                  Toggle demo event feed
                </CommandItem>
                <CommandItem className="min-h-11" onSelect={() => run(onReset)}>
                  Reset camera
                </CommandItem>
              </CommandGroup>
              <CommandGroup heading="Shared challenges">
                {challenges.map((challenge) => (
                  <CommandItem
                    key={challenge.id}
                    className="min-h-11"
                    onSelect={() => run(() => onChallenge(challenge.id))}
                  >
                    {kidLabels ? challenge.kidTitle : challenge.title}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading={kidLabels ? "Project parts" : "Modules"}>
                {modules.map((module) => (
                  <CommandItem
                    key={module.id}
                    className="min-h-11"
                    onSelect={() => run(() => onModule(module.id))}
                  >
                    {module.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
