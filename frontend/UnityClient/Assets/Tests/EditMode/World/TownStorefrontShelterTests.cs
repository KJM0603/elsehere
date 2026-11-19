using System.Linq;
using A305.EditorTools.World;
using A305.Weather;
using NUnit.Framework;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace A305.World.Tests
{
    public class TownStorefrontShelterTests
    {
        /// <summary>
        /// 마을 매장(경찰서 포함) 실내는 마을 씬 안에 있어, 플레이어를 따라오는 비가 지붕을 뚫고 내리지 않도록
        /// 1층 실내 전체를 날씨 효과가 내리지 않는 곳으로 둔다. 문 앞 보도는 비가 와야 한다.
        /// </summary>
        [Test]
        public void EveryStorefrontInteriorIsShelteredButTheSidewalkIsNot()
        {
            var scene = EditorSceneManager.OpenScene("Assets/Scenes/Production/TownScene.unity");
            Transform buildings = scene
                .GetRootGameObjects()
                .Single(root => root.name == "Environment")
                .transform.Find("TownMainstreet/BackgroundBuildings");

            foreach (
                TownStorefrontBuilder.Storefront storefront in TownStorefrontBuilder.Storefronts
            )
            {
                Transform building = buildings.Find(storefront.Name);
                Assert.That(building, Is.Not.Null, storefront.Name);
                WeatherShelter[] shelters = building.GetComponentsInChildren<WeatherShelter>();

                foreach (float x in new[] { -3.5f, 0f, 3.5f })
                foreach (float z in new[] { -.3f, -4f, -7.5f })
                {
                    Vector3 floor = building.TransformPoint(new Vector3(x, 0, z));
                    Assert.That(
                        shelters.Any(shelter => shelter.Contains(floor)),
                        Is.True,
                        $"{storefront.Name} 실내 ({x}, {z})에 비가 내립니다."
                    );
                }
                Vector3 sidewalk = building.TransformPoint(new Vector3(0, 0, 1.5f));
                Assert.That(
                    shelters.Any(shelter => shelter.Contains(sidewalk)),
                    Is.False,
                    $"{storefront.Name} 문 앞 보도에는 비가 와야 합니다."
                );
            }
        }
    }
}
