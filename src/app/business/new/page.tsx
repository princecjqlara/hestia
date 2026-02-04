import BusinessForm from '@/components/BusinessForm';

export default function NewBusinessPage() {
    return (
        <div className="max-w-2xl mx-auto px-4 py-12">
            <div className="text-center mb-10">
                <h1 className="text-3xl font-bold mb-3">Tell us about your business</h1>
                <p className="text-gray-400">
                    We&apos;ll use this information to generate relevant personas for testing your hooks.
                </p>
            </div>

            <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-6 md:p-8">
                <BusinessForm />
            </div>
        </div>
    );
}
