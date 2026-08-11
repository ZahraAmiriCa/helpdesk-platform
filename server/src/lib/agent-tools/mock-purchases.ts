// Mock purchase data standing in for a real orders/billing system.
// In a real implementation this would be a Prisma model (e.g. `Purchase`)
// populated by the checkout flow. For this first version we keep the
// database schema unchanged and use an in-memory fixture instead.

export interface MockPurchase {
  email: string;
  courseName: string;
  /** ISO date string (YYYY-MM-DD) */
  purchaseDate: string;
  /** 0-100 */
  percentCompleted: number;
}

export const mockPurchases: MockPurchase[] = [
  {
    email: "jane.doe@example.com",
    courseName: "The Ultimate DSA Bootcamp",
    purchaseDate: "2026-08-01",
    percentCompleted: 10,
  },
  {
    email: "john.smith@example.com",
    courseName: "Docker Mastery",
    purchaseDate: "2026-07-20",
    percentCompleted: 45,
  },
  {
    email: "maria.garcia@example.com",
    courseName: "React Ninja",
    purchaseDate: "2026-06-01",
    percentCompleted: 95,
  },
  {
    email: "alex.wong@example.com",
    courseName: "Node.js API Masterclass",
    purchaseDate: "2026-01-15",
    percentCompleted: 30,
  },
];

export function findPurchaseByEmail(email: string): MockPurchase | undefined {
  const normalized = email.trim().toLowerCase();
  return mockPurchases.find((p) => p.email.toLowerCase() === normalized);
}
