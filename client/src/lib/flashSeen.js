const key = (scope) => `epic-flash-seen:${scope}`;

export const hadFlashSales = (scope) => {
  try {
    return localStorage.getItem(key(scope)) === "1";
  } catch {
    return false;
  }
};

export const rememberFlashSales = (scope, count) => {
  try {
    if (count > 0) localStorage.setItem(key(scope), "1");
    else localStorage.removeItem(key(scope));
  } catch {
    return;
  }
};
