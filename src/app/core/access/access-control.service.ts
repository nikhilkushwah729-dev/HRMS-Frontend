import { Injectable } from '@angular/core';
import {
  AccessCondition,
  AccessEvaluation,
  AccessUser,
  AccessBlockReason,
  MenuItemConfig,
  UserInfoAccess,
} from './access.models';

type PermissionMap = Record<string, boolean>;
type RoleAlias = 'admin' | 'non_super_admin';

@Injectable({
  providedIn: 'root',
})
export class AccessControlService {
  private normalizeBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      return normalized === '1' || normalized === 'true' || normalized === 'yes';
    }
    return Boolean(value);
  }

  private normalizePermissionMap(
    permissions: AccessUser['permissions'] | undefined,
  ): PermissionMap {
    if (!permissions) return {};

    if (Array.isArray(permissions)) {
      return permissions.reduce<PermissionMap>((acc, permission) => {
        if (typeof permission === 'string') {
          acc[permission] = true;
          return acc;
        }
        if (!permission?.key) return acc;
        acc[permission.key] = this.normalizeBoolean(permission.allowed);
        return acc;
      }, {});
    }

    return Object.keys(permissions).reduce<PermissionMap>((acc, key) => {
      acc[key] = this.normalizeBoolean(permissions[key]);
      return acc;
    }, {});
  }

  private normalizeList(input?: string | string[]): string[] {
    if (!input) return [];
    return Array.isArray(input) ? input.filter(Boolean) : [input].filter(Boolean);
  }

  isSuperAdmin(user: AccessUser | null | undefined): boolean {
    if (!user) return false;
    if (user.role === 'super_admin' || user.roleScope === 'global') return true;
    if ((user as any).isSuperAdmin || (user as any).is_super_admin) return true;
    const roleId = Number((user as any).roleId ?? (user as any).role_id ?? 0);
    if (roleId === 1) return true;
    const roleStr = String(user.role || '').toLowerCase().replace(/[_-]/g, ' ');
    return (
      roleStr.includes('super admin') ||
      roleStr.includes('superadmin') ||
      roleStr === 'founder' ||
      roleStr === 'owner'
    );
  }

  private satisfiesRole(
    user: AccessUser | null | undefined,
    roles?: string | string[],
  ): boolean {
    const allowedRoles = this.normalizeList(roles);
    if (allowedRoles.length === 0) return true;
    if (!user) return false;

    const userRole = user.role;
    return allowedRoles.some((role) => {
      const normalized = role as RoleAlias | string;
      if (normalized === 'admin') {
        return userRole === 'organization_admin' || userRole === 'hr_manager' || userRole === 'admin';
      }
      if (normalized === 'non_super_admin') {
        return userRole !== 'super_admin';
      }
      return userRole === normalized;
    });
  }

  private readUserInfoValue(
    userInfo: UserInfoAccess | undefined,
    key: string | number | symbol,
  ): unknown {
    if (!userInfo) return undefined;
    return (userInfo as Record<string, unknown>)[String(key)];
  }

  private satisfiesUserInfo(
    userInfo: UserInfoAccess | undefined,
    conditions?: AccessCondition['userInfo'],
  ): boolean {
    if (!conditions || conditions.length === 0) return true;

    return conditions.every((condition) => {
      const currentValue = this.readUserInfoValue(userInfo, condition.key);
      const expectedValue = condition.value;
      const operator = condition.operator ?? 'truthy';

      switch (operator) {
        case 'eq':
          return currentValue === expectedValue;
        case 'neq':
          return currentValue !== expectedValue;
        case 'gt':
          return Number(currentValue) > Number(expectedValue);
        case 'gte':
          return Number(currentValue) >= Number(expectedValue);
        case 'lt':
          return Number(currentValue) < Number(expectedValue);
        case 'lte':
          return Number(currentValue) <= Number(expectedValue);
        case 'truthy':
        default:
          return this.normalizeBoolean(currentValue);
      }
    });
  }

  canAccess(
    user: AccessUser | null | undefined,
    permission: string | string[] | undefined,
  ): boolean {
    if (!permission) return true;
    if (!user) return false;
    if (user.role === 'super_admin' || user.roleScope === 'global') return true;

    const permissionMap = this.normalizePermissionMap(user.permissions);
    const permissionKeys = this.normalizeList(permission);
    return permissionKeys.length === 0 || permissionKeys.some((key) => Boolean(permissionMap[key]));
  }

  hasAddon(
    user: AccessUser | null | undefined,
    addon: string | string[] | undefined,
  ): boolean {
    if (!addon) return true;
    if (!user) return false;

    const normalizedAddons = new Map<string, boolean>();
    for (const [addonKey, enabled] of Object.entries(user.addons ?? {})) {
      normalizedAddons.set(addonKey.toLowerCase(), this.normalizeBoolean(enabled));
    }

    const addonKeys = this.normalizeList(addon);
    return addonKeys.every((key) => {
      const direct = this.normalizeBoolean(user.addons?.[key]);
      return direct || Boolean(normalizedAddons.get(key.toLowerCase()));
    });
  }

  hasTab(
    user: AccessUser | null | undefined,
    tab: string | string[] | undefined,
  ): boolean {
    if (!tab) return true;
    if (!user) return false;

    const tabKeys = this.normalizeList(tab);
    return tabKeys.every((key) => this.normalizeBoolean(user.tabs?.[key]));
  }

  canAccessModule(user: AccessUser | null | undefined, module: AccessCondition | MenuItemConfig): boolean {
    return this.evaluateModuleAccess(user, module).allowed;
  }

  evaluateModuleAccess(
    user: AccessUser | null | undefined,
    module: AccessCondition | MenuItemConfig,
  ): AccessEvaluation {
    if (!module) {
      return {
        allowed: true,
        discoverable: true,
        lockedByAddon: false,
        blockedBy: [],
      };
    }
    if (!user) {
      return {
        allowed: false,
        discoverable: false,
        lockedByAddon: false,
        blockedBy: ['permission'],
      };
    }

    if (this.isSuperAdmin(user)) {
      return {
        allowed: true,
        discoverable: true,
        lockedByAddon: false,
        blockedBy: [],
      };
    }

    const condition = module as AccessCondition;
    const blockedBy: AccessBlockReason[] = [];
    const hasAddonRequirement = this.normalizeList(condition.addon ?? []).length > 0;
    const hasRole = this.satisfiesRole(user, condition.roles);
    const hasPermissions = this.canAccess(user, condition.permission ?? []);
    const hasTabs = this.hasTab(user, condition.tab ?? []);
    const hasUserInfo = this.satisfiesUserInfo(user.userInfo, condition.userInfo);
    const hasAddons = this.hasAddon(user, condition.addon ?? []);

    if (!hasRole) blockedBy.push('role' as AccessBlockReason);
    if (!hasPermissions) blockedBy.push('permission');
    if (!hasTabs) blockedBy.push('tab');
    if (!hasUserInfo) blockedBy.push('userInfo');
    if (!hasAddons) blockedBy.push('addon');

    const discoverable = hasRole && hasPermissions && hasTabs && hasUserInfo;
    const lockedByAddon = discoverable && hasAddonRequirement && !hasAddons;

    return {
      allowed: discoverable && hasAddons,
      discoverable,
      lockedByAddon,
      blockedBy,
    };
  }
}
