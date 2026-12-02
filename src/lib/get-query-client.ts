import { QueryClient, defaultShouldDehydrateQuery, isServer } from '@tanstack/react-query'

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        // Hindari refetch otomatis di server yang bisa memicu loop
        refetchOnMount: false,
        refetchOnWindowFocus: false,
      },
      dehydrate: {
        // include pending queries in dehydration
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === 'pending',
      },
    },
  })
}

// Global variable hanya untuk browser, BUKAN untuk server
let browserQueryClient: QueryClient | undefined = undefined

export function getQueryClient() {
  if (isServer) {
    // ⚠️ PENTING: Di Server, SELALU buat instance baru untuk setiap request.
    // Jangan pernah share queryClient antar request user yang berbeda!
    return makeQueryClient()
  } else {
    // Di Browser, kita boleh pakai singleton (global)
    if (!browserQueryClient) browserQueryClient = makeQueryClient()
    return browserQueryClient
  }
}