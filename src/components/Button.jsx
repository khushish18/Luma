import React from 'react';
import { useAudio } from '../context/AudioContext';

export const Button = React.forwardRef(function Button(
  {
    children,
    onClick,
    variant = 'primary',
    size = 'md',
    disabled = false,
    className = '',
    icon: Icon = null,
    sound = 'tap',
    ...props
  },
  ref
) {
  const { playTap } = useAudio();

  const handleClick = (e) => {
    if (disabled) return;
    if (sound === 'tap') {
      playTap();
    }
    if (onClick) {
      onClick(e);
    }
  };

  const baseStyles =
    'inline-flex items-center justify-center font-bold rounded-2xl transition-colors duration-150 select-none active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-luma-green';

  const sizeStyles = {
    sm: 'px-3.5 py-2 text-xs sm:text-sm gap-1.5 min-h-[38px]',
    md: 'px-5 py-2.5 text-sm gap-2 min-h-[44px]',
    lg: 'px-6 py-3.5 text-base gap-2 min-h-[52px]',
    xl: 'px-7 py-4 text-lg gap-2.5 min-h-[58px]'
  };

  const variantStyles = {
    primary: 'bg-luma-green hover:bg-luma-green-hover text-white shadow-luma-sm',
    secondary: 'bg-white hover:bg-luma-cream-warm text-luma-navy border border-luma-border',
    soft: 'bg-luma-sage-soft hover:bg-luma-sage text-luma-green',
    terracotta: 'bg-luma-coral hover:bg-luma-coral-hover text-white shadow-luma-sm',
    peach: 'bg-luma-yellow hover:bg-ambercalm-100 text-luma-navy',
    lavender: 'bg-luma-lavender hover:bg-lavender-200 text-luma-navy',
    amber: 'bg-luma-coral hover:bg-luma-coral-hover text-white',
    danger: 'bg-coralsoft-100 hover:bg-coralsoft-200 text-coralsoft-600',
    ghost: 'bg-transparent hover:bg-luma-cream-warm text-luma-navy'
  };

  return (
    <button
      ref={ref}
      data-luma-btn="true"
      data-luma-variant={variant}
      onClick={handleClick}
      disabled={disabled}
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant] || variantStyles.primary} ${className}`}
      {...props}
    >
      {Icon && <Icon className="w-4 h-4 flex-shrink-0" />}
      {children}
    </button>
  );
});
