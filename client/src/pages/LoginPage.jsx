import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, GlassSurface, Logo, Input, useToast } from '../components';
import { useAuth } from '../features/auth/AuthContext';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const user = await login(values);
      toast.success('Signed in');
      const destination = location.state?.from || (user.onboardingCompleted ? '/app' : '/onboarding');
      navigate(destination, { replace: true });
    } catch (err) {
      setServerError(err.message);
      toast.error(err.message);
    }
  };

  return (
    <div className="container" style={{ maxWidth: '460px', paddingTop: '48px', paddingBottom: '48px' }}>
      <GlassSurface level="base" className="p-6 stack-4 rounded-panel">
        <Logo to="/" />
        <div>
          <h1>Log in to StepPrep</h1>
          <p className="text-sm text-muted">
            Continue to your study plan, syllabus progress, and test analytics.
          </p>
        </div>

        {serverError && (
          <div className="subtle-panel text-sm text-danger" role="alert">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="stack-4" noValidate>
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="student@example.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" variant="primary" loading={isSubmitting}>
            Log in
          </Button>
        </form>

        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Need an account? <Link to="/register">Create account</Link>
        </p>
      </GlassSurface>
    </div>
  );
}
