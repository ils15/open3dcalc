import {
  useLayoutStore,
  type WorkspaceWidth,
} from "@/shared/stores/layoutStore";

export const WORKSPACE_CONTAINER_CLASSES: Record<WorkspaceWidth, string> = {
  focused: "max-w-7xl mx-auto w-full",
  standard: "w-full max-w-none mx-auto",
  wide: "w-full max-w-none mx-auto",
};

export const WORKSPACE_MAIN_PADDING: Record<WorkspaceWidth, string> = {
  focused: "p-3 sm:p-4 lg:px-5 lg:py-6",
  standard: "p-4 sm:p-5 lg:p-6 lg:px-8",
  wide: "p-4 sm:p-5 lg:p-6 lg:px-8",
};

export function getWorkspaceContainerClass(width: WorkspaceWidth): string {
  return WORKSPACE_CONTAINER_CLASSES[width];
}

export function useWorkspaceContainerClass(): string {
  const workspaceWidth = useLayoutStore((s) => s.workspaceWidth ?? "standard");
  return getWorkspaceContainerClass(workspaceWidth);
}
