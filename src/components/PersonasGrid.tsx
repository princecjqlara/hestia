'use client';

import { useState } from 'react';
import PersonaCard from './PersonaCard';
import { Persona } from '@/types';

interface PersonasGridProps {
    personas: Persona[];
}

export default function PersonasGrid({ personas }: PersonasGridProps) {
    const [showAll, setShowAll] = useState(false);
    const INITIAL_COUNT = 12;

    const displayedPersonas = showAll ? personas : personas.slice(0, INITIAL_COUNT);
    const hasMore = personas.length > INITIAL_COUNT;
    const remainingCount = personas.length - INITIAL_COUNT;

    return (
        <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {displayedPersonas.map((persona) => (
                    <PersonaCard key={persona.id} persona={persona} />
                ))}
            </div>

            {hasMore && (
                <div className="mt-6 text-center">
                    {showAll ? (
                        <button
                            onClick={() => setShowAll(false)}
                            className="px-6 py-3 bg-gray-700/50 hover:bg-gray-600/50 text-gray-300 rounded-xl transition-all"
                        >
                            ▲ Show Less
                        </button>
                    ) : (
                        <button
                            onClick={() => setShowAll(true)}
                            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-medium rounded-xl transition-all shadow-lg"
                        >
                            👥 Load All {remainingCount} More Personas
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
