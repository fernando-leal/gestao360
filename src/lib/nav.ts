import { NAV, type NavGroup, type NavItem } from "./constants";
import { hasAnyPermission, type AuthUser } from "./auth";

function permitido(user: AuthUser, perm?: string | string[]) {
  if (!perm) return true;
  return hasAnyPermission(user, perm);
}

export function navParaUsuario(user: AuthUser): NavGroup[] {
  return NAV.map((grupo) => {
    const itens = grupo.itens
      .map((item) => {
        if (!permitido(user, item.perm)) return null;
        if (item.children) {
          const children = item.children.filter((child) => permitido(user, child.perm));
          if (children.length === 0) return null;
          return { ...item, children } satisfies NavItem;
        }
        return item;
      })
      .filter((item): item is NavItem => !!item);
    return { ...grupo, itens };
  }).filter((grupo) => grupo.itens.length > 0);
}

export function rotuloRota(pathname: string, nav: NavGroup[]) {
  let categoria = "";
  let titulo = "Painel";
  for (const grupo of nav) {
    for (const item of grupo.itens) {
      if (item.href && pathname === item.href) {
        return { categoria: grupo.categoria, titulo: item.label };
      }
      if (item.children) {
        const filho = item.children.find((c) => pathname === c.href || pathname.startsWith(`${c.href}/`));
        if (filho) return { categoria: grupo.categoria, titulo: filho.label };
        if (pathname.startsWith(`/${item.label.toLowerCase()}`)) {
          categoria = grupo.categoria;
          titulo = item.label;
        }
      }
    }
  }
  return { categoria, titulo };
}
