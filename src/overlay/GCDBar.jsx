import React from 'react';

/**
 * GCDBar — Global Cooldown progress bar
 * When isPassive is true, the bar fill turns green.
 */
export default function GCDBar({ progress, state, remaining, isPassive }) {
    let fillClass = 'gcd-fill';
    let fillStyle = {};

    switch (state) {
        case 'running':
            fillStyle = { width: `${progress * 100}%` };
            fillClass += isPassive ? ' gcd-fill-passive' : ' gcd-fill-active';
            break;
        case 'complete':
            fillStyle = { width: '100%' };
            fillClass += ' gcd-fill-complete';
            break;
        case 'error-gcd':
        case 'error-key':
            fillStyle = { width: `${progress * 100}%` };
            fillClass += isPassive ? ' gcd-fill-passive' : ' gcd-fill-active';
            break;
        default:
            fillStyle = { width: '0%' };
    }

    return (
        <div className="gcd-bar">
            <div className={fillClass} style={fillStyle} />
            {state === 'running' && remaining && (
                <span className="gcd-remaining">{remaining}</span>
            )}
        </div>
    );
}
