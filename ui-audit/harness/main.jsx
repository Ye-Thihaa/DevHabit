import React from "react";
import { createRoot } from "react-dom/client";
import { createRootRoute, createRouter, RouterProvider, Outlet } from "@tanstack/react-router";
import { Route as DashboardRoute } from "@/routes/dashboard";
import { Route as TeamRoute } from "@/routes/team";
import { Route as SettingsRoute } from "@/routes/settings";
import { Route as LogRoute } from "@/routes/log";
import "@/styles.css";
localStorage.setItem("theme", "dark");
const root = createRootRoute({ component: () => <Outlet /> });
const dashboard = DashboardRoute.update({ path: "/dashboard", getParentRoute: () => root });
const team = TeamRoute.update({ path: "/team", getParentRoute: () => root });
const settings = SettingsRoute.update({ path: "/settings", getParentRoute: () => root });
const log = LogRoute.update({ path: "/log", getParentRoute: () => root });
const router = createRouter({
  routeTree: root.addChildren([dashboard, team, settings, log]),
  basepath: "/ui-audit/harness",
});
createRoot(document.getElementById("root")).render(<RouterProvider router={router} />);
