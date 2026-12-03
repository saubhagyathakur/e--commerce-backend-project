export function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'E-Commerce Backend API',
      version: '1.0.0',
      description:
        'Production-grade E-Commerce REST API with JWT refresh rotation, RBAC, catalog, cart, coupons, idempotent transactional checkout, order lifecycle, reviews, wishlist, and admin analytics.',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    paths: {
      '/auth/register': { post: { summary: 'Register customer account', tags: ['Auth'] } },
      '/auth/login': { post: { summary: 'Login and obtain JWT pair', tags: ['Auth'] } },
      '/auth/refresh': { post: { summary: 'Rotate refresh token', tags: ['Auth'] } },
      '/auth/logout': { post: { summary: 'Revoke refresh token(s)', tags: ['Auth'], security: [{ bearerAuth: [] }] } },
      '/users/me': {
        get: { summary: 'Get current user profile', tags: ['Users'], security: [{ bearerAuth: [] }] },
        patch: { summary: 'Update profile', tags: ['Users'], security: [{ bearerAuth: [] }] },
      },
      '/users/me/change-password': {
        post: { summary: 'Change account password', tags: ['Users'], security: [{ bearerAuth: [] }] },
      },
      '/users/me/addresses': {
        get: { summary: 'List saved shipping addresses', tags: ['Addresses'], security: [{ bearerAuth: [] }] },
        post: { summary: 'Create shipping address', tags: ['Addresses'], security: [{ bearerAuth: [] }] },
      },
      '/users/me/addresses/{id}': {
        patch: { summary: 'Update shipping address', tags: ['Addresses'], security: [{ bearerAuth: [] }] },
        delete: { summary: 'Delete shipping address', tags: ['Addresses'], security: [{ bearerAuth: [] }] },
      },
      '/categories': {
        get: { summary: 'List categories', tags: ['Categories'] },
        post: { summary: 'Create category (Admin)', tags: ['Categories'], security: [{ bearerAuth: [] }] },
      },
      '/categories/{idOrSlug}': {
        get: { summary: 'Get category by ID or slug', tags: ['Categories'] },
      },
      '/products': {
        get: { summary: 'Search, filter, sort, and paginate products', tags: ['Products'] },
        post: { summary: 'Create product (Admin)', tags: ['Products'], security: [{ bearerAuth: [] }] },
      },
      '/products/{idOrSlug}': {
        get: { summary: 'Get product by ID or slug', tags: ['Products'] },
      },
      '/products/{id}/stock': {
        patch: { summary: 'Adjust product inventory (Admin)', tags: ['Products'], security: [{ bearerAuth: [] }] },
      },
      '/products/{productId}/reviews': {
        get: { summary: 'List product reviews', tags: ['Reviews'] },
        post: { summary: 'Create or update product review', tags: ['Reviews'], security: [{ bearerAuth: [] }] },
      },
      '/wishlist': {
        get: { summary: 'List wishlist products', tags: ['Wishlist'], security: [{ bearerAuth: [] }] },
      },
      '/wishlist/{productId}': {
        post: { summary: 'Add product to wishlist', tags: ['Wishlist'], security: [{ bearerAuth: [] }] },
        delete: { summary: 'Remove product from wishlist', tags: ['Wishlist'], security: [{ bearerAuth: [] }] },
      },
      '/cart': {
        get: { summary: 'Get shopping cart with live availability', tags: ['Cart'], security: [{ bearerAuth: [] }] },
        delete: { summary: 'Clear shopping cart', tags: ['Cart'], security: [{ bearerAuth: [] }] },
      },
      '/cart/items': {
        post: { summary: 'Add item to cart', tags: ['Cart'], security: [{ bearerAuth: [] }] },
      },
      '/cart/items/{productId}': {
        patch: { summary: 'Update cart item quantity', tags: ['Cart'], security: [{ bearerAuth: [] }] },
        delete: { summary: 'Remove item from cart', tags: ['Cart'], security: [{ bearerAuth: [] }] },
      },
      '/coupons/validate': {
        post: { summary: 'Validate coupon against subtotal', tags: ['Coupons'], security: [{ bearerAuth: [] }] },
      },
      '/orders': {
        post: { summary: 'Idempotent transactional checkout', tags: ['Orders'], security: [{ bearerAuth: [] }] },
        get: { summary: 'List my orders', tags: ['Orders'], security: [{ bearerAuth: [] }] },
      },
      '/orders/{id}': {
        get: { summary: 'Get order details', tags: ['Orders'], security: [{ bearerAuth: [] }] },
      },
      '/orders/{id}/pay': {
        post: { summary: 'Pay for pending order', tags: ['Orders'], security: [{ bearerAuth: [] }] },
      },
      '/orders/{id}/cancel': {
        post: { summary: 'Cancel order and restore inventory', tags: ['Orders'], security: [{ bearerAuth: [] }] },
      },
      '/admin/analytics': {
        get: { summary: 'Admin sales and inventory analytics', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
      '/admin/inventory/low-stock': {
        get: { summary: 'Low-stock inventory alert list', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
      '/admin/orders': {
        get: { summary: 'List all orders (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
      '/admin/orders/{id}/status': {
        patch: { summary: 'Transition order status (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
      '/admin/coupons': {
        get: { summary: 'List all coupons (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }] },
        post: { summary: 'Create coupon (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
      '/admin/users': {
        get: { summary: 'List users (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }] },
      },
    },
  };
}
