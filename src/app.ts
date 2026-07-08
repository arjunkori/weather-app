import { ApolloServer } from '@apollo/server';

import { resolvers, typeDefs } from './graphql';
import type { GraphQLContext } from './graphql/context';
import { formatError } from './middleware/error';

/**
 * Build the Apollo Server instance (transport-agnostic). Kept separate from
 * `server.ts` so it can be constructed in tests without binding a port.
 *
 * Introspection is enabled so reviewers can explore the schema via the Apollo
 * Sandbox; disable it (or gate on NODE_ENV) for a hardened production deploy.
 */
export function createApolloServer(): ApolloServer<GraphQLContext> {
  return new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers,
    formatError,
    introspection: true,
  });
}
