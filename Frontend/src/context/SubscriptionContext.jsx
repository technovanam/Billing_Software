import { createContext, useContext } from "react";
import { getAccess } from "../utils/subscriptionAccess";

// Provided by components/SubscriptionGate: the live business profile and its trial / autopay access.
export const SubscriptionContext = createContext({ profile: null, access: getAccess(null) });
export const useSubscription = () => useContext(SubscriptionContext);
