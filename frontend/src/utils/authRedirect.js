export const ROLES = Object.freeze({
  USER: "USER",
  ADMIN: "ADMIN",
});

export const getDashboardPath = (role) => {
  switch (role) {
    case ROLES.ADMIN:
      return "/admin/dashboard";

    case ROLES.USER:
      return "/dashboard";

    default:
      return "/403";
  }
};