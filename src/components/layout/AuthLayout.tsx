import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AariniLogo } from '../common/BrandElements';
import { GlassToastStack } from '../common/NotificationComponents';

export const AuthLayout: React.FC<{
  children: React.ReactNode;
  backTo?: string;
}> = ({ children, backTo }) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (backTo) {
      navigate(backTo);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div
      data-auth-layout="true"
      className="min-h-dvh flex flex-col bg-[#FAF6F2] text-[#292020] font-sans overflow-x-clip"
    >
      {/* Compact Header with Back Navigation + Brand Logo */}
      <header className="bg-white border-b border-[#EFE6DF]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Go back"
              className="w-10 h-10 -ml-2 rounded-lg text-[#292020] hover:bg-[#FAEEE7] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <Link to="/" className="inline-flex items-center shrink-0">
              <AariniLogo size="sm" />
            </Link>
          </div>
          <span className="text-[12px] text-[#75645E] hidden sm:inline">Secure Account Access</span>
        </div>
      </header>

      {/* Main Centered Compact Auth Container */}
      <main className="flex-1 flex flex-col justify-start sm:justify-center w-full max-w-[440px] mx-auto px-5 py-6 sm:py-10">
        <div className="w-full rounded-[10px] bg-white border border-[#EAE0D8] p-5 sm:p-7">
          {children}
        </div>

        {/* Minimal Legal Links */}
        <footer className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[12px] text-[#75645E]">
          <Link to="/privacy-policy" className="hover:text-[#800E30] hover:underline">
            Privacy Policy
          </Link>
          <span aria-hidden="true">•</span>
          <Link to="/terms-and-conditions" className="hover:text-[#800E30] hover:underline">
            Terms &amp; Conditions
          </Link>
        </footer>
      </main>

      <GlassToastStack />
    </div>
  );
};
