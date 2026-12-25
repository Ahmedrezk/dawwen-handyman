export const S = {
  profile: null,   // صف profiles بتاع المستخدم الحالي
  tech: null,      // صف technicians لو المستخدم فني
  settings: null,  // صف app_settings
  zones: [],
  areas: [],
  trades: [],
};
export function isAdmin() { return !!(S.profile && S.profile.role === 'admin'); }
export function isGM() { return !!(S.profile && S.profile.role === 'admin' && S.profile.admin_role === 'general_manager'); }
export function hasRole(r) { return isGM() || !!(S.profile && S.profile.admin_role === r); }
