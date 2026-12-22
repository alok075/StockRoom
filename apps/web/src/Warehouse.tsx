function Carton({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke="#122d40"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M0 0l48-24 48 24v53L48 77 0 53Z" fill={color} />
      <path d="M0 0l48 24 48-24-48-24Z" fill="white" fillOpacity=".38" />
      <path d="M48 24v53l48-24V0Z" fill="#092b46" fillOpacity=".22" />
      <path d="M20-10l48 24v14l10-5V9L30-15Z" fill="#fff7dc" stroke="none" />
      <path d="M8 24l24 12v15L8 39Z" fill="#fff" stroke="none" />
      {[12, 15, 20, 22, 26, 28].map((v) => (
        <path key={v} d={`M${v} ${v / 2 + 22}v9`} strokeWidth={v % 2 ? 2 : 1} />
      ))}
    </g>
  );
}
export function Warehouse() {
  return (
    <svg aria-hidden="true" className="warehouse" viewBox="0 0 500 410">
      <defs>
        <pattern id="grid" width="80" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 0L80 40M80 0L0 40" stroke="currentColor" opacity=".12" />
        </pattern>
      </defs>
      <path
        fill="url(#grid)"
        d="M0 220 260 90 500 210V330L340 410H140L0 340Z"
      />
      <path fill="#132a3a" opacity=".24" d="M31 252 267 134 477 239 241 357Z" />
      {[0, 1].map((n) => (
        <g key={n} transform={`translate(0 ${-n * 110})`}>
          <path
            fill="#86acbb"
            stroke="#142d41"
            strokeWidth="3"
            d="M52 238 266 131 386 191 172 298Z"
          />
          <path
            fill="#416575"
            stroke="#142d41"
            strokeWidth="3"
            d="M52 238 172 298 386 191v12L172 310 52 250Z"
          />
          <Carton x={169} y={124} color={n ? '#ff9154' : '#f4cf94'} />
          <Carton x={117} y={150} color="#b4e8d8" />
          <Carton x={65} y={176} color="#f5d199" />
          <Carton x={222} y={151} color="#f5d199" />
          {!n && <Carton x={170} y={177} color="#ff9154" />}
          <Carton x={118} y={203} color={n ? '#ff9154' : '#f5d199'} />
        </g>
      ))}
      {[
        [51, 250],
        [172, 310],
        [386, 203],
      ].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y + 8}v-235`} stroke="#112e41" strokeWidth="12" />
          <path
            d={`M${x - 2} ${y + 8}v-235`}
            stroke="#a2c8cf"
            strokeWidth="5"
          />
        </g>
      ))}
      <Carton x={340} y={223} color="#ff9154" />
      <Carton x={287} y={250} color="#f5d199" />
      <Carton x={287} y={197} color="#b4e8d8" />
      <Carton x={231} y={301} color="#ff9154" />
    </svg>
  );
}
