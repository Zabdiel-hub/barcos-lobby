# Hornea src/world/golfito.bin y muestra los trazados útiles para golfito_map.json.
# Uso: perl tools/bake-map.pl <carpeta con r1.json (Overpass) y t_X_Y.png (terrarium z13)>
# Costa, manglar, muelles y carretera: © colaboradores de OpenStreetMap (ODbL).
# Relieve: Terrain Tiles de AWS (SRTM y otros).
use strict; use warnings; use JSON::PP; use Compress::Zlib; use POSIX qw(floor);
my $dir = shift or die "falta la carpeta de datos\n";
my ($LON, $LAT, $KX, $KZ) = (-83.165, 8.62, 110062, 110574);   # origen local, metros por grado
my ($X0, $Z0, $CELL, $W, $H) = (-3400, -3800, 27.5, 320, 310); # rejilla en metros reales
my $PI = 4 * atan2(1, 1);

local $/; open my $f, '<:raw', "$dir/r1.json" or die; my $osm = decode_json(<$f>);
my (@coast, @mangrove, @piers, @roads);
for my $e (@{$osm->{elements}}) {
  my $t = $e->{tags} || {};
  my @parts = $e->{geometry} ? ($e->{geometry}) : map { $_->{geometry} } @{$e->{members} || []};
  for my $g (grep { $_ } @parts) {
    my @p = map { [($_->{lon} - $LON) * $KX, -($_->{lat} - $LAT) * $KZ] } @$g;
    push @coast, \@p if ($t->{natural} || '') eq 'coastline';
    push @mangrove, \@p if $t->{wetland};
    push @piers, [$t->{name} || '', \@p] if ($t->{man_made} || '') eq 'pier';
    push @roads, [$t->{name} || '', \@p] if ($t->{highway} || '') eq 'primary';
  }
}

# --- Relieve: teselas terrarium, metros = R*256 + G + B/256 - 32768
my %tile;
sub tile { my ($x, $y) = @_; $tile{"$x,$y"} //= do {
  open my $p, '<:raw', "$dir/t_${x}_$y.png" or die "falta tesela $x $y\n"; my $d = <$p>;
  my ($pos, $z, $bpp) = (8, '', 3);
  while ($pos < length $d) { my ($n, $type) = unpack 'Na4', substr $d, $pos, 8;
    $bpp = 4 if $type eq 'IHDR' && unpack('C', substr $d, $pos + 17, 1) == 6;
    $z .= substr $d, $pos + 8, $n if $type eq 'IDAT'; $pos += 12 + $n; }
  my $raw = uncompress($z); my @prev = (0) x (256 * $bpp); my @h;
  for my $r (0 .. 255) { my $o = $r * (256 * $bpp + 1); my $ft = ord substr $raw, $o, 1;
    my @l = unpack 'C*', substr $raw, $o + 1, 256 * $bpp;
    for my $i (0 .. $#l) { my $a = $i >= $bpp ? $l[$i - $bpp] : 0; my $b = $prev[$i]; my $c = $i >= $bpp ? $prev[$i - $bpp] : 0;
      my $q = 0; if ($ft == 1) { $q = $a } elsif ($ft == 2) { $q = $b } elsif ($ft == 3) { $q = ($a + $b) >> 1 }
      elsif ($ft == 4) { my $p = $a + $b - $c; my ($pa, $pb, $pc) = (abs $p - $a, abs $p - $b, abs $p - $c); $q = $pa <= $pb && $pa <= $pc ? $a : $pb <= $pc ? $b : $c }
      $l[$i] = ($l[$i] + $q) & 255; }
    push @h, map { $l[$_ * $bpp] * 256 + $l[$_ * $bpp + 1] + $l[$_ * $bpp + 2] / 256 - 32768 } 0 .. 255; @prev = @l; }
  \@h } }
sub elevation { my ($x, $z) = @_;
  my $u = (($x / $KX + $LON) + 180) / 360 * 8192 * 256 - 0.5;
  my $l = ($LAT - $z / $KZ) * $PI / 180; my $s = sin($l) / cos($l);
  my $v = (1 - log($s + sqrt($s * $s + 1)) / $PI) / 2 * 8192 * 256 - 0.5;
  my ($iu, $iv) = (floor($u), floor($v)); my ($a, $b) = ($u - $iu, $v - $iv);
  my $at = sub { my ($i, $j) = @_; tile($i >> 8, $j >> 8)->[($j & 255) * 256 + ($i & 255)] };
  ($at->($iu, $iv) * (1 - $a) + $at->($iu + 1, $iv) * $a) * (1 - $b) + ($at->($iu, $iv + 1) * (1 - $a) + $at->($iu + 1, $iv + 1) * $a) * $b }

# --- Distancia exacta a la costa
my @dist = (400) x ($W * $H); my $reach = 330;
for my $w (@coast) { for my $i (1 .. $#$w) {
  my ($ax, $az, $bx, $bz) = (@{$w->[$i - 1]}, @{$w->[$i]}); my ($dx, $dz) = ($bx - $ax, $bz - $az); my $ll = $dx * $dx + $dz * $dz or next;
  my ($x1, $x2) = sort { $a <=> $b } $ax, $bx; my ($z1, $z2) = sort { $a <=> $b } $az, $bz;
  for my $j (floor(($z1 - $reach - $Z0) / $CELL) .. floor(($z2 + $reach - $Z0) / $CELL) + 1) { next if $j < 0 || $j >= $H;
    for my $k (floor(($x1 - $reach - $X0) / $CELL) .. floor(($x2 + $reach - $X0) / $CELL) + 1) { next if $k < 0 || $k >= $W;
      my ($px, $pz) = ($X0 + $k * $CELL - $ax, $Z0 + $j * $CELL - $az);
      my $t = ($px * $dx + $pz * $dz) / $ll; $t = $t < 0 ? 0 : $t > 1 ? 1 : $t;
      my $d = sqrt(($px - $t * $dx) ** 2 + ($pz - $t * $dz) ** 2); $dist[$j * $W + $k] = $d if $d < $dist[$j * $W + $k]; } } } }

# --- Mar o tierra: se dibuja la costa en una rejilla fina y se inunda desde el golfo
my $F = 4; my ($FW, $FH, $fc) = ($W * $F, $H * $F, $CELL / $F); my $map = "\0" x ($FW * $FH);
for my $w (@coast) { for my $i (1 .. $#$w) { my ($ax, $az, $bx, $bz) = (@{$w->[$i - 1]}, @{$w->[$i]});
  my $n = 1 + floor(sqrt(($bx - $ax) ** 2 + ($bz - $az) ** 2) / $fc * 3);
  for my $s (0 .. $n) { my ($c, $r) = (floor(($ax + ($bx - $ax) * $s / $n - $X0) / $fc + 0.5), floor(($az + ($bz - $az) * $s / $n - $Z0) / $fc + 0.5));
    substr($map, $r * $FW + $c, 1) = "\1" if $c >= 0 && $c < $FW && $r >= 0 && $r < $FH; } } }
my @q;
for my $s ([100, 80], [-3000, 900]) { push @q, floor(($s->[1] - $Z0) / $fc) * $FW + floor(($s->[0] - $X0) / $fc) }
while (@q) { my $i = pop @q; next if substr($map, $i, 1) ne "\0"; substr($map, $i, 1) = "\2"; my $c = $i % $FW;
  push @q, $i - 1 if $c > 0; push @q, $i + 1 if $c < $FW - 1; push @q, $i - $FW if $i >= $FW; push @q, $i + $FW if $i + $FW < $FW * $FH; }

# --- Manglar por relleno par-impar
my @wet = (0) x ($W * $H);
for my $j (0 .. $H - 1) { my $z = $Z0 + $j * $CELL + 0.37; my @x;
  for my $w (@mangrove) { for my $i (1 .. $#$w) { my ($a, $b) = ($w->[$i - 1], $w->[$i]);
    push @x, $a->[0] + ($b->[0] - $a->[0]) * ($z - $a->[1]) / ($b->[1] - $a->[1]) if ($a->[1] > $z) != ($b->[1] > $z); } }
  @x = sort { $a <=> $b } @x;
  for (my $i = 0; $i + 1 < @x; $i += 2) { for my $k (0 .. $W - 1) { my $x = $X0 + $k * $CELL; $wet[$j * $W + $k] = 255 if $x > $x[$i] && $x < $x[$i + 1] } } }

my ($sdf, $elev, $mud, $sea) = ('', '', '', 0);
for my $j (0 .. $H - 1) { for my $k (0 .. $W - 1) { my $i = $j * $W + $k;
  my $water = substr($map, $j * $F * $FW + $k * $F, 1) eq "\2"; $sea++ if $water;
  my $d = $dist[$i] * ($water ? -1 : 1);                      # + tierra, - mar; 1 paso = 2,5 m
  my $v = floor($d / 2.5 + 0.5); $sdf .= pack 'c', $v > 127 ? 127 : $v < -127 ? -127 : $v;
  my $e = $water ? 0 : elevation($X0 + $k * $CELL, $Z0 + $j * $CELL); $e = 0 if $e < 0;
  my $s = floor(sqrt($e) * 12 + 0.5); $elev .= pack 'C', $s > 255 ? 255 : $s;   # metros = (v/12)²
  my ($n, $m) = (0, 0); for my $b (-1 .. 1) { for my $a (-1 .. 1) { my ($c, $r) = ($k + $a, $j + $b); next if $c < 0 || $r < 0 || $c >= $W || $r >= $H; $n++; $m += $wet[$r * $W + $c] } }
  $mud .= pack 'C', $m / $n; } }
open my $o, '>:raw', 'src/world/golfito.bin' or die; print $o $sdf, $elev, $mud; close $o;
printf "rejilla %dx%d, mar %.0f%%\n", $W, $H, 100 * $sea / ($W * $H);
sub show { join ' ', map { sprintf '[%d,%d]', @$_ } @_ }
for (@piers) { my ($n, $p) = @$_; my ($x1, $x2, $z1, $z2) = (1e9, -1e9, 1e9, -1e9);
  for (@$p) { $x1 = $_->[0] if $_->[0] < $x1; $x2 = $_->[0] if $_->[0] > $x2; $z1 = $_->[1] if $_->[1] < $z1; $z2 = $_->[1] if $_->[1] > $z2 }
  my $s = sqrt(($x2 - $x1) ** 2 + ($z2 - $z1) ** 2); print "muelle $n ", floor($s), " m ", show(@$p), "\n" if $s > 45 && @$p < 26; }
for (@roads) { my ($n, $p) = @$_; my @k = ($p->[0]); for (@$p) { push @k, $_ if sqrt(($_->[0] - $k[-1][0]) ** 2 + ($_->[1] - $k[-1][1]) ** 2) > 130 } push @k, $p->[-1];
  print "via $n ", show(@k), "\n" if $p->[0][0] < 5500; }
