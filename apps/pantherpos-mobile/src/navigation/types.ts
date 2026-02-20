import type { NavigatorScreenParams } from '@react-navigation/native';

export type RootStackParamList = {
  Connect: undefined;
  Login: undefined;
  AppDrawer: NavigatorScreenParams<AppScreenParamList>;
  MobileConnect: undefined;
  StocktakeCount: { sessionId: number; sessionName: string };
};

/** Every screen accessible from the sidebar – flat list, no nesting. */
export type AppScreenParamList = {
  Home: undefined;
  Billing: undefined;
  Products: undefined;
  Customers: undefined;
  Reports: undefined;
  Accounting: undefined;
  Tasks: undefined;
  Settings: undefined;
  AIAssist: undefined;
  SalesHistory: undefined;
  Suppliers: undefined;
  PurchaseOrders: undefined;
  Stocktake: undefined;
  Vouchers: undefined;
  Promotions: undefined;
  Staff: undefined;
  CashManagement: undefined;
  EndOfDay: undefined;
  Notifications: undefined;
  Barcodes: undefined;
  Estimates: undefined;
  AuditLogs: undefined;
  GstDashboard: undefined;
  ChartOfAccounts: undefined;
  TrialBalance: undefined;
  BalanceSheet: undefined;
  Marketing: undefined;
  TallySync: undefined;
};

export type MoreStackParamList = {
  MoreMenu: undefined;
  SalesHistory: undefined;
  Suppliers: undefined;
  PurchaseOrders: undefined;
  Stocktake: undefined;
  Vouchers: undefined;
  Promotions: undefined;
  Staff: undefined;
  CashManagement: undefined;
  EndOfDay: undefined;
  Notifications: undefined;
  Barcodes: undefined;
  Estimates: undefined;
  AuditLogs: undefined;
  GstDashboard: undefined;
  ChartOfAccounts: undefined;
  TrialBalance: undefined;
  BalanceSheet: undefined;
  Marketing: undefined;
};
