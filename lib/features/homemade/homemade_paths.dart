abstract final class HomemadePaths {
  static const list = '/homemade';
  static const shop = '/homemade/shop';
  static const newProduct = '/homemade/shop/new';
  static const orders = '/homemade/orders';
  static const sales = '/homemade/orders?side=selling';
  static String product(String id) => '/homemade/products/$id';
  static String editProduct(String id) => '/homemade/shop/$id';
  static String orderForm(String id) => '/homemade/products/$id/order';
  static String order(String id) => '/homemade/orders/$id';

  /// The same two pages for someone without an account.
  static const guestList = '/browse/homemade';
  static String guestProduct(String id) => '/browse/homemade/$id';
}
