using System.Linq;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace A305.World.Tests
{
    public class PlayModeSceneAssetKeeperTests
    {
        [Test]
        public void Keepable_KeepsProjectAssetsTheScenesRead_IncludingPrefabsAndMaterials()
        {
            var read = new Object[]
            {
                FirstAsset<Mesh>("t:Mesh"),
                FirstAsset<Texture2D>("t:Texture2D"),
                FirstAsset<Material>("t:Material"),
                FirstAsset<GameObject>("t:Prefab"),
            };

            Assert.That(PlayModeSceneAssetKeeper.Keepable(read), Is.EquivalentTo(read));
        }

        [Test]
        public void Keepable_LeavesObjectsMadeInMemory()
        {
            var madeInMemory = new Mesh();
            try
            {
                Assert.That(
                    PlayModeSceneAssetKeeper.Keepable(new Object[] { madeInMemory }),
                    Is.Empty
                );
            }
            finally
            {
                Object.DestroyImmediate(madeInMemory);
            }
        }

        [Test]
        public void Keepable_LeavesDataAssetsWhoseValuesATestCouldCarryToTheNextTest()
        {
            var data = FirstAsset<ScriptableObject>("t:ScriptableObject");

            Assert.That(PlayModeSceneAssetKeeper.Keepable(new Object[] { data }), Is.Empty);
        }

        private static T FirstAsset<T>(string filter)
            where T : Object =>
            AssetDatabase
                .FindAssets(filter, new[] { "Assets" })
                .Select(guid =>
                    AssetDatabase.LoadAssetAtPath<T>(AssetDatabase.GUIDToAssetPath(guid))
                )
                .First(found => found != null);
    }
}
