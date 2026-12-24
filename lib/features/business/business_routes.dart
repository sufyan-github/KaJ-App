import 'package:go_router/go_router.dart';

import '../../core/features/feature_gate.dart';
import '../../core/features/feature_switches.dart';
import '../jobs/presentation/screens/jobs_screens.dart';
import 'presentation/business_detail_screen.dart';
import 'presentation/business_explore.dart';
import 'presentation/business_form_screen.dart';
import 'presentation/business_members_screen.dart';
import 'presentation/business_offerings_screen.dart';
import 'presentation/business_verification_screen.dart';
import 'presentation/collaboration_screens.dart';
import 'presentation/my_businesses_screen.dart';

/// Paths of the Business screens. All start with `/businesses`, `/partners`
/// or `/collaboration-requests`, which the paywall guard leaves free.
abstract final class BusinessRoutes {
  static const mine = '/businesses';
  static const create = '/businesses/new';
  static const partners = '/partners';
  static const collaborations = '/collaboration-requests';

  static String detail(String id) => '/businesses/$id';
  static String edit(String id) => '/businesses/$id/edit';
  static String members(String id) => '/businesses/$id/members';
  static String offerings(String id) => '/businesses/$id/offerings';
  static String verification(String id) => '/businesses/$id/verification';
  static String staffJob(String id) => '/businesses/$id/jobs/new';
  static String collaborate(String id) => '/businesses/$id/collaborate';
  static String collaboration(String id) => '/collaboration-requests/$id';
}

/// Screens of Business, partners and collaboration (always free).
List<RouteBase> businessRoutes() => [
  GoRoute(
    path: BusinessRoutes.mine,
    builder: (_, _) => const MyBusinessesScreen(),
  ),
  // Before `/businesses/:id`, so "new" is not read as an id.
  GoRoute(
    path: BusinessRoutes.create,
    builder: (_, _) => const FeatureScreen(
      feature: AppFeature.business,
      child: BusinessFormScreen(),
    ),
  ),
  GoRoute(
    path: '/businesses/:id',
    builder: (_, state) =>
        BusinessDetailScreen(businessId: state.pathParameters['id']!),
  ),
  GoRoute(
    path: '/businesses/:id/edit',
    builder: (_, state) => FeatureScreen(
      feature: AppFeature.business,
      child: BusinessFormScreen(businessId: state.pathParameters['id']),
    ),
  ),
  GoRoute(
    path: '/businesses/:id/jobs/new',
    builder: (_, state) =>
        CreateJobScreen(businessProfileId: state.pathParameters['id']),
  ),
  GoRoute(
    path: '/businesses/:id/members',
    builder: (_, state) =>
        BusinessMembersScreen(businessId: state.pathParameters['id']!),
  ),
  GoRoute(
    path: '/businesses/:id/offerings',
    builder: (_, state) => FeatureScreen(
      feature: AppFeature.business,
      child: BusinessOfferingsScreen(businessId: state.pathParameters['id']!),
    ),
  ),
  GoRoute(
    path: '/businesses/:id/verification',
    builder: (_, state) =>
        BusinessVerificationScreen(businessId: state.pathParameters['id']!),
  ),
  GoRoute(
    path: BusinessRoutes.partners,
    builder: (_, _) => const FeatureScreen(
      feature: AppFeature.business,
      child: PartnersScreen(),
    ),
  ),
  GoRoute(
    path: '/businesses/:id/collaborate',
    builder: (_, state) => FeatureScreen(
      feature: AppFeature.business,
      child: CollaborationRequestFormScreen(
        subjectType: 'BUSINESS',
        subjectId: state.pathParameters['id']!,
      ),
    ),
  ),
  GoRoute(
    path: BusinessRoutes.collaborations,
    builder: (_, _) => const CollaborationListScreen(),
  ),
  GoRoute(
    path: '/collaboration-requests/:id',
    builder: (_, state) =>
        CollaborationDetailScreen(requestId: state.pathParameters['id']!),
  ),
];
