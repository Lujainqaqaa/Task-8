import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map } from 'rxjs';

export interface Product {
  id: number;
  title: string;
  thumbnail: string;
  images: string[];
  description: string;
  category: string;
  brand?: string;
  price: number;
  rating: number;
  discountPercentage?: number;
  stock?: number;
  weight?: number;
  dimensions?: { width: number; height: number; depth: number };
  warrantyInformation?: string;
}
export interface Line { product: Product; quantity: number }
export interface Customer { name: string; email: string; phone: string; address: string }
export const categories: Record<string, string> = {
  laptops: 'Laptops', smartphones: 'Smartphones', tablets: 'Tablets',
  'mobile-accessories': 'Mobile accessories',
};
export function unitCents(product: Product) {
  return Math.round(product.price * (100 - (product.discountPercentage ?? 0)));
}

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'https://dummyjson.com';
  private readonly cart = signal<Line[]>([]);
  readonly lines = this.cart.asReadonly();
  readonly receipt = signal<{ id: number; customer: Customer; lines: Line[]; total: number } | null>(null);

  constructor() {
    try { this.cart.set(JSON.parse(localStorage.getItem('task8-cart') ?? '[]')); }
    catch { this.cart.set([]); }
  }

  list(category?: string) {
    const path = category ? '/category/' + encodeURIComponent(category) : '';
    return this.http.get<{ products: Product[] }>(this.endpoint + '/products' + path + '?limit=0')
      .pipe(map(result => result.products.filter(product => Object.hasOwn(categories, product.category))));
  }

  product(id: number) {
    return this.http.get<Product>(this.endpoint + '/products/' + id);
  }

  change(product: Product, delta: number) {
    const lines = this.lines();
    const quantity = Math.max(0, Math.min(product.stock ?? Infinity,
      (lines.find(line => line.product.id === product.id)?.quantity ?? 0) + delta));
    const updated = lines.filter(line => line.product.id !== product.id);
    if (quantity) updated.splice(lines.findIndex(line => line.product.id === product.id) < 0
      ? updated.length : lines.findIndex(line => line.product.id === product.id), 0, { product, quantity });
    this.save(updated);
  }

  remove(id: number) {
    this.save(this.lines().filter(line => line.product.id !== id));
  }

  clear() { this.save([]); }

  total(lines = this.lines()) {
    return lines.reduce((sum, line) => sum + unitCents(line.product) * line.quantity, 0) / 100;
  }

  order(customer: Customer, lines: Line[]) {
    return this.http.post<{ id: number }>(this.endpoint + '/carts/add', {
      userId: 1, customer, total: this.total(lines),
      products: lines.map(line => ({ id: line.product.id, quantity: line.quantity })),
    });
  }

  private save(lines: Line[]) {
    this.cart.set(lines);
    try { localStorage.setItem('task8-cart', JSON.stringify(lines)); } catch {}
  }
}
