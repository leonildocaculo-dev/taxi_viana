import { getAuth } from "firebase/auth";
import { FirebaseApp } from "firebase/app";

export const getAppAuth = (app: FirebaseApp) => {
  return getAuth(app);
};
