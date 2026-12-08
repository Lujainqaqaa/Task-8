# Task 8 — Circuit Supply

Electronics storefront built with Angular. The project is a standalone implementation of the Task 8 requirements.

## Run locally

Use Node.js 22.22.3 or newer in the 22.x series, Node 24.15+ in the 24.x series, or Node 26.x.

```bash
npm install
npm start
```

Open http://localhost:4200. Run `npm run build` to compile the production app.

## API

- `GET /products?limit=0` loads the electronics catalog.
- `GET /products/:id` loads the detail page.
- `GET /products/category/:slug?limit=0` loads a category.
- `POST /carts/add` submits the cart and returns a simulated order ID.

The Catalog uses DummyJSON's laptops, smartphones, tablets and mobile-accessories categories. Offers and the cart use discounted prices rounded to cents. The cart persists in local storage. The order confirmation is kept for the active page session and uses the submitted customer data alongside the returned order ID. DummyJSON simulates order creation. Enter fictional contact and address information during checkout.

API base URL: https://dummyjson.com
