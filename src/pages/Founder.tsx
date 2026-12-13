import DetailPageShell from '@/components/DetailPageShell';

const Founder = () => (
  <DetailPageShell title="Founder" closeTo="/menu">
    <div className="flex items-center justify-center min-h-[55vh]">
      <div className="text-center space-y-4">
        <h1
          className="text-3xl sm:text-5xl font-bold bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Made by Abhishek Dhatarwal
        </h1>
        <p className="text-xl sm:text-2xl text-muted-foreground" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>for Buddies</p>
        <p className="text-base sm:text-lg italic text-muted-foreground/70" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>Made by Civil Engineer</p>
      </div>
    </div>
  </DetailPageShell>
);

export default Founder;
