Shader "Elsehere/TownHorizon"
{
    Properties { _BaseMap("Town atlas", 2D) = "white" {} }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent" "RenderType"="Transparent" }
        Cull Off
        ZWrite Off
        Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
            CBUFFER_END
            struct Attributes { float4 position : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 position : SV_POSITION; float2 uv : TEXCOORD0; };
            Varyings Vert(Attributes input)
            {
                Varyings o;
                o.position = TransformObjectToHClip(input.position.xyz);
                o.uv = TRANSFORM_TEX(input.uv, _BaseMap);
                return o;
            }
            half4 Frag(Varyings input) : SV_Target
            {
                half4 color = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv);
                // 서쪽 연장 도로에서도 원경 카드의 세로 끝이 사각 판처럼 드러나지 않게 감쇠한다.
                color.a *= smoothstep(0, .14, min(input.uv.x, 1 - input.uv.x));
                clip(color.a - .01);
                // 2D 원경도 현재 환경광과 해의 밝기를 받아 밤에 발광하지 않게 한다.
                half3 daylight = SampleSH(half3(0,1,0)) + GetMainLight().color * .3;
                color.rgb *= clamp(daylight, .055, 1);
                return color;
            }
            ENDHLSL
        }
    }
}
