import { Role } from "../generated/prisma/enums";
import { CartOwner } from "../app/modules/cart/cart.interface";
import { WishlistOwner } from "../app/modules/wishlist/wishlist.interface";

declare global {
  namespace Express {
    interface Request {
      user: {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        role: Role | null;
        emailVerified: boolean;
        isDeleted: boolean;
        deletedAt: Date | null;
      };
      validatedQuery?: unknown;
      cartOwner?: CartOwner;
      wishlistOwner?: WishlistOwner;
    }
  }
}

export {};
