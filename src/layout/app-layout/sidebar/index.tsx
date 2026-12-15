"use client";

import { Sidebar, SidebarContent, useSidebar } from "@/components/ui/sidebar";
import { usePathname } from "@/i18n/navigation";
import { useCan } from "@/lib/can";
import { useMemo, useState } from "react";
import { administrationItems, analyticsItems, dataCollectionItems, isPathActive, navItems, surveyItems } from "./data";
import AppSidebarHeader from "./sidebar-header";
import SidebarNavGroup from "./sidebar-nav-group";
import type { MenuType, NavItem } from "./types";

const menuSections: { type: MenuType; labelKey: string; items: NavItem[] }[] = [
  { type: "main", labelKey: "groups.menu", items: navItems },
  { type: "surveys", labelKey: "groups.surveyManagement", items: surveyItems },
  { type: "dataCollection", labelKey: "groups.dataCollection", items: dataCollectionItems },
  { type: "analytics", labelKey: "groups.analytics", items: analyticsItems },
  { type: "administration", labelKey: "groups.administration", items: administrationItems },
];

export default function AppSidebar() {
  const { open, isMobile, isHovered } = useSidebar();
  const pathname = usePathname();
  const can = useCan();
  const showContent = open || isHovered || isMobile;

  // Each link appears only if the user may view it.
  const sections = useMemo(
    () =>
      menuSections
        .map((section) => ({
          ...section,
          items: section.items
            .map((item) => ({
              ...item,
              subItems: item.subItems?.filter((s) => !s.permission || can(s.permission)),
            }))
            .filter(
              (item) =>
                (!item.permission || can(item.permission)) &&
                (!item.subItems || item.subItems.length > 0),
            ),
        }))
        .filter((section) => section.items.length > 0),
    [can],
  );

  const findOpen = (path: string) => {
    for (const section of sections) {
      const index = section.items.findIndex((nav) =>
        nav.subItems?.some((s) => isPathActive(s.path, path)),
      );
      if (index >= 0) return { type: section.type, index };
    }
    return null;
  };

  const [openSubmenu, setOpenSubmenu] = useState<{ type: MenuType; index: number } | null>(
    () => findOpen(pathname),
  );
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpenSubmenu(findOpen(pathname));
  }

  const handleSubmenuToggle = (index: number, menuType: MenuType) => {
    setOpenSubmenu((prev) =>
      prev && prev.type === menuType && prev.index === index ? null : { type: menuType, index },
    );
  };

  return (
    <Sidebar side="left" collapsible="icon">
      <AppSidebarHeader showContent={showContent} />

      <SidebarContent className="overflow-y-auto bg-sidebar-500 px-5 pt-6 duration-300 ease-linear">
        <nav className="mb-6">
          <div className="flex flex-col gap-4">
            {sections.map((section) => (
              <SidebarNavGroup
                key={section.type}
                labelKey={section.labelKey}
                menuType={section.type}
                items={section.items}
                openSubmenu={openSubmenu}
                showContent={showContent}
                pathname={pathname}
                onToggleSubmenu={handleSubmenuToggle}
              />
            ))}
          </div>
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
