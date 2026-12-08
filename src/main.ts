import { CurrencyPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router, RouterLink, RouterLinkActive, RouterOutlet, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, map, of, switchMap, timeout } from 'rxjs';
import { categories, Product, Store, unitCents } from './store';

@Component({
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './catalog.html',
})
class Catalog {
  readonly store = inject(Store);
  readonly categories = Object.entries(categories);
  readonly products = signal<Product[]>([]);
  readonly category = signal('');
  readonly offers = signal(false);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly search = signal('');
  readonly visible = computed(() => this.products().filter(product =>
    product.title.toLowerCase().includes(this.search().trim().toLowerCase())));
  readonly price = (product: Product) => unitCents(product) / 100;
  readonly label = (product: Product) => categories[product.category];

  constructor() {
    const route = inject(ActivatedRoute);
    combineLatest([route.data, route.queryParamMap]).pipe(
      switchMap(([data, query]) => {
        this.category.set(query.get('category') ?? '');
        this.offers.set(Boolean(data['offers']));
        this.loading.set(true);
        this.error.set('');
        this.products.set([]);
        const category = this.category();
        return (category && !Object.hasOwn(categories, category) ? of([]) : this.store.list(category))
          .pipe(timeout(12000), map(products => ({
            products: this.offers() ? products.filter(product => (product.discountPercentage ?? 0) > 0) : products,
            error: '',
          })), catchError(() => of({ products: [], error: 'The catalog could not load. Refresh to try again.' })));
      }), takeUntilDestroyed(),
    ).subscribe(result => {
      this.loading.set(false);
      this.products.set(result.products);
      this.error.set(result.error);
    });
  }
}

@Component({
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './detail.html',
})
class Detail {
  readonly store = inject(Store);
  readonly item = signal<Product | null>(null);
  readonly loading = signal(true);
  readonly price = (product: Product) => unitCents(product) / 100;
  readonly label = (product: Product) => categories[product.category];

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(
      switchMap(params => {
        this.loading.set(true);
        this.item.set(null);
        const id = Number(params.get('id'));
        return Number.isSafeInteger(id) && id > 0
          ? this.store.product(id).pipe(timeout(12000), catchError(() => of(null)))
          : of(null);
      }), takeUntilDestroyed(),
    ).subscribe(product => {
      this.item.set(product && Object.hasOwn(categories, product.category) ? product : null);
      this.loading.set(false);
    });
  }
}

@Component({
  imports: [CurrencyPipe, RouterLink, ReactiveFormsModule],
  templateUrl: './cart.html',
})
class Cart {
  readonly store = inject(Store);
  private readonly router = inject(Router);
  readonly checkout = inject(ActivatedRoute).snapshot.data['checkout'];
  readonly pending = signal(false);
  readonly error = signal('');
  readonly price = (product: Product) => unitCents(product) / 100;
  readonly subtotal = (product: Product, quantity: number) => unitCents(product) * quantity / 100;
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S.*\S|\S/)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(/\+?[0-9 ()-]{7,24}/), Validators.pattern(/(?:\D*\d){7,}/)]],
    address: ['', [Validators.required, Validators.pattern(/\S.*\S|\S/)]],
  });

  submit() {
    this.form.markAllAsTouched();
    const lines = this.store.lines();
    if (this.pending() || this.form.invalid || !lines.length) return;
    const customer = this.form.getRawValue();
    const total = this.store.total(lines);
    this.pending.set(true);
    this.error.set('');
    this.store.order(customer, lines).pipe(
      timeout(15000),
      catchError(() => {
        this.error.set('Your order could not be confirmed. Your cart is still available.');
        return EMPTY;
      }),
      finalize(() => this.pending.set(false)),
    ).subscribe(response => {
      if (!Number.isSafeInteger(response.id)) {
        this.error.set('The API did not return an order ID. Your cart is still available.');
        return;
      }
      this.store.receipt.set({ id: response.id, customer, lines, total });
      this.store.clear();
      void this.router.navigate(['/confirmation']);
    });
  }
}

@Component({
  imports: [CurrencyPipe, RouterLink],
  template: `
    @if (store.receipt(); as receipt) {
      <section class="panel receipt">
        <p class="eyebrow">ORDER #{{ receipt.id }}</p>
        <h1>Order confirmed</h1>
        <p>Thank you, {{ receipt.customer.name }}. Your demo order was submitted successfully.</p>
        <ul class="receipt-items">
          @for (line of receipt.lines; track line.product.id) {
            <li>{{ line.product.title }} × {{ line.quantity }}</li>
          }
        </ul>
        <p><strong>Total</strong> {{ receipt.total | currency }}</p>
        <p><strong>Delivery address</strong> {{ receipt.customer.address }}</p>
        <a class="button" routerLink="/">Continue shopping</a>
      </section>
    } @else {
      <h1>Order confirmation</h1>
      <p>No recent order is available in this session.</p>
      <a class="button" routerLink="/">Browse electronics</a>
    }
  `,
})
class Confirmation {
  readonly store = inject(Store);
}

@Component({
  selector: 'store-app',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header><div class="nav">
      <a class="logo" routerLink="/">CIRCUIT<span>.</span> SUPPLY</a>
      <nav aria-label="Main navigation">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}">Electronics</a>
        <a routerLink="/offers" routerLinkActive="active">Offers</a>
        <a class="cart-link" routerLink="/cart" routerLinkActive="active">Cart <span>{{ count() }}</span></a>
      </nav>
    </div></header>
    <main><router-outlet /></main>
    <footer>Circuit Supply <span>Demo electronics storefront</span></footer>
  `,
})
class App {
  private readonly store = inject(Store);
  readonly count = computed(() => this.store.lines().reduce((sum, line) => sum + line.quantity, 0));
}

bootstrapApplication(App, { providers: [
  provideHttpClient(),
  provideRouter([
    { path: '', component: Catalog, title: 'Electronics | Circuit Supply' },
    { path: 'offers', component: Catalog, data: { offers: true }, title: 'Offers | Circuit Supply' },
    { path: 'product/:id', component: Detail, title: 'Product | Circuit Supply' },
    { path: 'cart', component: Cart, title: 'Cart | Circuit Supply' },
    { path: 'checkout', component: Cart, data: { checkout: true }, title: 'Checkout | Circuit Supply' },
    { path: 'confirmation', component: Confirmation, title: 'Order confirmation | Circuit Supply' },
    { path: '**', redirectTo: '' },
  ], withHashLocation(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
] }).catch(console.error);
