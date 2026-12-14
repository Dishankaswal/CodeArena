export const supabase = {
  auth: {
    signInWithPassword: async () => { throw new Error('Configure the sign-in mock for this DOM test') },
    signUp: async () => { throw new Error('Configure the registration mock for this DOM test') },
    signOut: async () => ({ error: null }),
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  from: () => { throw new Error('Configure an explicit database mock for this DOM test') },
}
