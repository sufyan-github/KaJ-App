import 'package:go_router/go_router.dart';

import '../../core/features/feature_gate.dart';
import '../../core/features/feature_switches.dart';
import 'homemade_paths.dart';
import 'presentation/homemade_list_screen.dart';
import 'presentation/homemade_order_form_screen.dart';
import 'presentation/homemade_order_screen.dart';
import 'presentation/homemade_orders_screen.dart';
import 'presentation/homemade_product_form_screen.dart';
import 'presentation/homemade_product_screen.dart';
import 'presentation/homemade_shop_screen.dart';

/// Home-made products and orders. Orders and the own shop stay open while
/// the part is switched off, so nothing begun is lost from sight.
List<RouteBase> homemadeRoutes() => [
  GoRoute(
    path: HomemadePaths.list,
    builder: (_, _) => const FeatureScreen(
      feature: AppFeature.homemade,
      child: HomemadeListScreen(),
    ),
  ),
  GoRoute(
    path: HomemadePaths.shop,
    builder: (_, _) => const HomemadeShopScreen(),
  ),
  GoRoute(
    path: HomemadePaths.newProduct,
    builder: (_, _) => const FeatureScreen(
      feature: AppFeature.homemade,
      child: HomemadeProductFormScreen(),
    ),
  ),
  GoRoute(
    path: '/homemade/shop/:id',
    builder: (_, state) =>
        HomemadeProductFormScreen(productId: state.pathParameters['id']),
  ),
  GoRoute(
    path: HomemadePaths.orders,
    builder: (_, state) => HomemadeOrdersScreen(
      selling: state.uri.queryParameters['side'] == 'selling',
    ),
  ),
  GoRoute(
    path: '/homemade/orders/:id',
    builder: (_, state) =>
        HomemadeOrderScreen(orderId: state.pathParameters['id']!),
  ),
  GoRoute(
    path: '/homemade/products/:id',
    builder: (_, state) => FeatureScreen(
      feature: AppFeature.homemade,
      child: HomemadeProductScreen(productId: state.pathParameters['id']!),
    ),
  ),
  GoRoute(
    path: '/homemade/products/:id/order',
    builder: (_, state) => FeatureScreen(
      feature: AppFeature.homemade,
      child: HomemadeOrderFormScreen(productId: state.pathParameters['id']!),
    ),
  ),
  GoRoute(
    path: HomemadePaths.guestList,
    builder: (_, _) => const HomemadeListScreen(isGuest: true),
  ),
  GoRoute(
    path: '/browse/homemade/:id',
    builder: (_, state) => HomemadeProductScreen(
      productId: state.pathParameters['id']!,
      isGuest: true,
    ),
  ),
];
